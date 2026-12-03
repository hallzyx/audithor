// Motor de auditoría de Audithor (scoring por reglas, sin ML).
// Pregunta central: ¿qué porcentaje de los ingresos de la cuenta procede de contrapartes
// independientes de su dueño? Todo se calcula con datos públicos de Mirror Node.
import { HBAR, subjectMovements, payerOf, sendersOf, receiversOf, tsNum } from './flows.js';
import { BudgetExceeded } from './mirror.js';
import { isSystemAccount } from '../lib/ids.js';
import { ENGINE_VERSION, REPORT_SCHEMA } from '../config.js';
import { buildReport } from './report.js';

export class AuditError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.code = code;
    Object.assign(this, extra);
  }
}

export const CLASSES = ['third', 'linked', 'circular', 'unverified', 'unanalyzed'];

const DAY = 86400;

/**
 * Ejecuta una auditoría completa.
 * @param {object} o
 * @param {object} o.ledger           implementación de la interfaz Ledger (ledger.js)
 * @param {string} o.account          "0.0.x" ya validado
 * @param {object} o.rules            config/methodology.json
 * @param {string} o.network          testnet|mainnet
 * @param {string} o.hashscanBase     https://hashscan.io/testnet
 * @param {string[]} [o.declaredOwners] cuentas que el solicitante declara como propias del dueño
 * @param {number} [o.now]            ms epoch (inyectable para tests)
 * @param {{used:number,max:number}} [o.budget]
 */
export async function runAudit(o) {
  const { ledger, account: A, rules, network, hashscanBase } = o;
  const now = o.now ?? Date.now();
  const budget = o.budget;
  const declaredOwners = [...new Set((o.declaredOwners || []).filter((x) => x !== A))];
  const knownHubs = new Set(rules.knownHubs?.[network] || []);
  const sig = rules.signals;
  const lim = rules.limits;
  const partialNotes = [];

  const info = await ledger.account(A);
  if (!info) throw new AuditError('not_found', `La cuenta ${A} no existe en ${network}.`);

  const nowSec = Math.floor(now / 1000);
  const fromSec = nowSec - rules.windowDays * DAY;
  const fromTs = `${fromSec}.000000000`;
  const { items: rawTxs, truncated } = await ledger.agentTransactions(A, fromTs, { maxPages: lim.maxAgentPages });
  const txs = dedupe(rawTxs).filter((t) => !t.result || t.result === 'SUCCESS');
  const coveredFromSec = truncated && txs.length ? Math.floor(Math.min(...txs.map((t) => tsNum(t.consensus_timestamp)))) : fromSec;
  if (truncated) partialNotes.push(`La cuenta tiene más transacciones de las que se leen por auditoría (${txs.length}); la ventana efectiva empieza el ${isoDate(coveredFromSec)}.`);

  // ---- 1. Ingresos, costos y comisiones
  const income = []; // {ts, tsNum, txId, asset, amount, from, viaFacilitator}
  const outflows = []; // {ts, tsNum, txId, asset, amount, to}
  let networkFees = 0;
  for (const tx of txs) {
    const ts = tx.consensus_timestamp;
    const payer = payerOf(tx);
    if (payer === A) networkFees += Number(tx.charged_tx_fee) || 0;
    for (const mv of subjectMovements(tx, A)) {
      for (const p of mv.parties) {
        const ev = { ts, tsNum: tsNum(ts), txId: tx.transaction_id, asset: mv.asset, amount: p.amount };
        if (mv.delta > 0) income.push({ ...ev, from: p.account, viaFacilitator: payer !== p.account && knownHubs.has(payer) ? payer : null, memo: memoOf(tx) });
        else outflows.push({ ...ev, to: p.account });
      }
    }
  }

  // ---- 2. Activos y activo principal
  const assetIds = [...new Set([...income, ...outflows].map((e) => e.asset))];
  const assetInfo = { [HBAR]: { id: HBAR, symbol: 'HBAR', decimals: 8 } };
  for (const id of assetIds) {
    if (id === HBAR) continue;
    const t = await safe(() => ledger.token(id), null);
    assetInfo[id] = { id, symbol: t?.symbol || id, decimals: t?.decimals ?? 0 };
  }
  const countBy = (arr, k) => arr.reduce((m, e) => m.set(e[k], (m.get(e[k]) || 0) + 1), new Map());

  // ---- 3. Cuentas concentradoras (hubs) y dueño
  const hubCache = new Map();
  const isHub = async (acc) => {
    if (knownHubs.has(acc) || isSystemAccount(acc)) return true;
    if (hubCache.has(acc)) return hubCache.get(acc);
    const p = (async () => {
      const recent = await safe(() => ledger.recentTransactions(acc, 100), []);
      const rec = new Set();
      for (const t of recent) if (sendersOf(t).includes(acc)) for (const r of receiversOf(t, acc)) rec.add(r);
      return rec.size >= sig.hubMinDistinctRecipients;
    })();
    hubCache.set(acc, p);
    return p;
  };

  const owners = new Map(); // acc -> {reason, evidence: [ts], date}
  for (const d of declaredOwners) owners.set(d, { reason: 'declared', evidence: [] });
  const agentCredits = await safe(() => ledger.firstCredits(A, 5), []);
  const creationTx = agentCredits[0];
  if (creationTx) {
    for (const s of sendersOf(creationTx, A)) {
      if (await isHub(s)) continue;
      if (!owners.has(s)) owners.set(s, { reason: 'creator', evidence: [creationTx.consensus_timestamp], date: creationTx.consensus_timestamp });
    }
  }
  if (info.key) {
    for (const acc of await safe(() => ledger.accountsByKey(info.key), [])) {
      if (acc !== A && !owners.has(acc)) owners.set(acc, { reason: 'same_key', evidence: [] });
    }
  }
  const ownerKeys = new Set(info.key ? [info.key] : []);
  for (const acc of owners.keys()) {
    const oi = await safe(() => ledger.account(acc), null);
    if (oi?.key) ownerKeys.add(oi.key);
  }

  // ---- 4. Clientes y rastreo de origen de fondos
  // Las transferencias directas del creador o de cuentas declaradas del dueño son aportes de capital,
  // no ingresos: se informan aparte y no entran en los porcentajes.
  const isCapitalSource = (acc) => ['creator', 'declared'].includes(owners.get(acc)?.reason);
  const ownerContributions = income.filter((e) => isCapitalSource(e.from));
  income.splice(0, income.length, ...income.filter((e) => !isCapitalSource(e.from)));
  const incomeCount = countBy(income, 'asset');
  let primary = HBAR;
  for (const [a, n] of incomeCount) if (n > (incomeCount.get(primary) || 0)) primary = a;
  const clientsMap = new Map();
  for (const e of income) {
    const c = clientsMap.get(e.from) || { account: e.from, payments: [], amounts: {} };
    c.payments.push(e);
    c.amounts[e.asset] = (c.amounts[e.asset] || 0) + e.amount;
    clientsMap.set(e.from, c);
  }
  const clients = [...clientsMap.values()].sort((a, b) => (b.amounts[primary] || 0) - (a.amounts[primary] || 0) || b.payments.length - a.payments.length);
  const outByTo = new Map();
  for (const e of outflows) {
    if (!outByTo.has(e.to)) outByTo.set(e.to, []);
    outByTo.get(e.to).push(e);
  }

  let traced = 0;
  let budgetHit = false;
  for (const c of clients) {
    c.payments.sort((a, b) => a.tsNum - b.tsNum);
    c.firstTs = c.payments[0].ts;
    c.lastTs = c.payments.at(-1).ts;
    c.signals = [];
    c.evidence = [];
    c.class = 'third';
    if (budgetHit || traced >= lim.maxClientsTraced) {
      c.class = 'unanalyzed';
      c.signals.push({ code: 'not_analyzed', text: 'No analizada: se alcanzó el límite de rastreo por auditoría' });
      continue;
    }
    try {
      await traceClient(c);
      traced++;
    } catch (e) {
      if (e instanceof BudgetExceeded) {
        budgetHit = true;
        c.class = 'unanalyzed';
        c.signals = [{ code: 'not_analyzed', text: 'No analizada: se alcanzó el límite de rastreo por auditoría' }];
      } else throw e;
    }
  }
  const unanalyzed = clients.filter((c) => c.class === 'unanalyzed').length;
  if (unanalyzed) partialNotes.push(`${unanalyzed} contraparte(s) no se rastrearon por los límites de la auditoría; cuentan como evidencia insuficiente.`);

  async function traceClient(c) {
    const C = c.account;
    const lastPay = c.payments.at(-1).tsNum;
    // a) cuenta del dueño
    if (owners.has(C)) {
      const o = owners.get(C);
      c.class = 'linked';
      c.signals.push(ownerSignal(o, C));
      c.evidence.push(...o.evidence);
      return;
    }
    const ci = await ledger.account(C);
    // b) misma llave pública
    if (ci?.key && ownerKeys.has(ci.key)) {
      c.class = 'linked';
      c.signals.push({ code: 'same_key', text: 'Misma llave pública que el agente o el dueño' });
      return;
    }
    // c) flujo circular directo: el agente pagó a C y C le pagó después
    const outs = (outByTo.get(C) || []).filter((o) => o.tsNum < lastPay).sort((a, b) => a.tsNum - b.tsNum);
    if (outs.length) {
      const first = outs[0];
      const back = c.payments.find((p) => p.tsNum > first.tsNum);
      const min = Math.max(0, Math.round((back.tsNum - first.tsNum) / 60));
      c.class = 'circular';
      c.hops = 2;
      c.signals.push({ code: 'circular', text: `Retorna al origen en 2 saltos (${fmtMinutes(min)})`, hops: 2, minutes: min });
      c.evidence.push(first.ts, back.ts);
      c.path = [A, C, A];
      return;
    }
    // d) origen de fondos hacia atrás, hasta maxHops niveles
    const seen = new Set([C]);
    let frontier = [{ acc: C, path: [C], ev: [], before: lastPay }];
    let hubOnly = false;
    for (let depth = 1; depth <= rules.maxHops && frontier.length; depth++) {
      const next = [];
      for (const node of frontier) {
        const credits = (await ledger.firstCredits(node.acc, sig.funderSampleCredits)).filter((t) => tsNum(t.consensus_timestamp) < node.before);
        const funders = [];
        for (const t of credits) {
          for (const s of sendersOf(t, node.acc)) {
            if (isSystemAccount(s) || funders.some((f) => f.acc === s)) continue;
            funders.push({ acc: s, ts: t.consensus_timestamp, tsNum: tsNum(t.consensus_timestamp) });
          }
        }
        for (const f of funders.slice(0, 4)) {
          const path = [f.acc, ...node.path];
          const ev = [f.ts, ...node.ev];
          if (f.acc === A) {
            c.class = 'circular';
            c.hops = path.length; // A -> ... -> C -> A
            const min = Math.max(0, Math.round((c.payments.find((p) => p.tsNum > f.tsNum)?.tsNum - f.tsNum) / 60) || 0);
            c.signals.push({ code: 'circular', text: `Retorna al origen en ${c.hops} saltos (${fmtMinutes(min)})`, hops: c.hops, minutes: min });
            c.evidence.push(...ev, c.payments.find((p) => p.tsNum > f.tsNum)?.ts || c.lastTs);
            c.path = [...path, A];
            return;
          }
          if (owners.has(f.acc)) {
            c.class = 'linked';
            c.hops = depth;
            c.signals.push({ code: 'owner_funded', text: depth === 1 ? `Fondeada por el dueño el ${isoDate(f.tsNum)}` : `Fondeada desde una cuenta del dueño a ${depth} saltos (${isoDate(f.tsNum)})`, hops: depth, funder: f.acc });
            c.evidence.push(...ev);
            c.path = path;
            return;
          }
          if (seen.has(f.acc)) continue;
          seen.add(f.acc);
          if (await isHub(f.acc)) {
            hubOnly = true;
            continue;
          }
          next.push({ acc: f.acc, path, ev, before: f.tsNum });
        }
      }
      frontier = next.slice(0, 6);
    }
    // e) ¿cuenta sin historial propio?
    const recent = await ledger.recentTransactions(C, sig.clientSampleTx);
    const cps = new Set();
    for (const t of recent) for (const x of [...sendersOf(t, C), ...receiversOf(t, C)]) if (x !== A && !owners.has(x) && !isSystemAccount(x) && !knownHubs.has(x)) cps.add(x);
    const created = tsNum(ci?.createdTs);
    const youngAtFirstPay = created && c.payments[0].tsNum - created <= sig.noHistoryMaxAgeDaysBeforeFirstPayment * DAY;
    if (cps.size <= sig.noHistoryMaxCounterparties && youngAtFirstPay) {
      c.class = 'unverified';
      c.signals.push({ code: 'no_history', text: `Cuenta creada ${fmtAge(c.payments[0].tsNum - created)} antes de pagar, sin historial propio (${cps.size} contraparte(s) aparte del agente)` });
      return;
    }
    if (cps.size <= sig.noHistoryMaxCounterparties) c.signals.push({ code: 'few_counterparties', text: `Cuenta antigua con pocas contrapartes propias en la muestra (${cps.size})` });
    else c.signals.push({ code: 'own_history', text: `Contraparte con historial propio (${cps.size}${recent.length >= sig.clientSampleTx ? '+' : ''} contrapartes)` });
    c.signals.push({ code: 'no_common_funding', text: hubOnly ? 'Sin fondeo común (solo cuentas concentradoras)' : 'Sin fondeo común' });
  }

  return buildReport({
    A, info, network, hashscanBase, rules, now, fromSec, coveredFromSec, nowSec, truncated, txCount: txs.length,
    income, outflows, ownerContributions, networkFees, primary, assetInfo, clients, owners, declaredOwners, partialNotes, budget,
    engineVersion: ENGINE_VERSION, schema: REPORT_SCHEMA,
  });
}

function ownerSignal(o, acc) {
  if (o.reason === 'declared') return { code: 'declared_owner', text: 'Cuenta declarada como del dueño por el solicitante' };
  if (o.reason === 'creator') return { code: 'creator', text: `Creó o fondeó la cuenta del agente (${isoDate(tsNum(o.date))})` };
  return { code: 'same_key', text: 'Misma llave pública que el agente' };
}

function dedupe(txs) {
  const m = new Map();
  for (const t of txs) m.set(t.consensus_timestamp + '|' + t.transaction_id + '|' + (t.nonce || 0), t);
  return [...m.values()];
}
function memoOf(tx) {
  if (!tx.memo_base64) return '';
  try {
    return Buffer.from(tx.memo_base64, 'base64').toString('utf8').slice(0, 100);
  } catch {
    return '';
  }
}
async function safe(fn, fallback) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof BudgetExceeded) throw e;
    return fallback;
  }
}
export function isoDate(sec) {
  return new Date(sec * 1000).toISOString().slice(0, 10);
}
function fmtMinutes(min) {
  if (min < 120) return `${min} min`;
  if (min < 48 * 60) return `${Math.round(min / 60)} h`;
  return `${Math.round(min / 1440)} días`;
}
function fmtAge(sec) {
  if (sec < 3600) return `${Math.max(1, Math.round(sec / 60))} min`;
  if (sec < 2 * DAY) return `${Math.round(sec / 3600)} h`;
  return `${Math.round(sec / DAY)} días`;
}
