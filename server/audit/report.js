// Construye el informe JSON versionado (audithor.report/v1): métricas, dictamen, hallazgos con evidencias.
// Voz Skald: hechos, cifras, ventana y enlace a la evidencia. Nunca acusa: describe flujos.
import { HBAR, tsNum } from './flows.js';
import { reportHash } from '../lib/canonical.js';
import { decideVerdict, computeScore } from './rules.js';

const DAY = 86400;
const MAX_INCOME_ROWS = 500;
const MAX_EVIDENCE = 12;

const CLASS_LABEL = { third: 'Tercero', linked: 'Vinculado', circular: 'Circular', unverified: 'Sin historial', unanalyzed: 'No analizada' };

export function buildReport(x) {
  const { A, info, network, hashscanBase, rules, nowSec, fromSec, coveredFromSec, primary, assetInfo, clients, owners } = x;
  const asset = assetInfo[primary];
  const unit = (n, a = asset) => round(n / 10 ** a.decimals, a.decimals);
  const txUrl = (ts) => `${hashscanBase}/transaction/${ts}`;
  const accUrl = (id) => `${hashscanBase}/account/${id}`;
  const classOf = new Map(clients.map((c) => [c.account, c.class]));

  // ---- métricas en el activo principal
  const inc = x.income.filter((e) => e.asset === primary);
  const out = x.outflows.filter((e) => e.asset === primary);
  const totalIncome = sum(inc.map((e) => e.amount));
  const byClass = Object.fromEntries(['third', 'linked', 'circular', 'unverified', 'unanalyzed'].map((k) => [k, 0]));
  for (const e of inc) byClass[classOf.get(e.from) || 'unanalyzed'] += e.amount;
  const pct = (v) => (totalIncome ? round((100 * v) / totalIncome, 1) : 0);
  const pcts = {
    third: pct(byClass.third),
    linked: pct(byClass.linked + byClass.circular),
    linkedOnly: pct(byClass.linked),
    circular: pct(byClass.circular),
    insufficient: pct(byClass.unverified + byClass.unanalyzed),
  };
  const linkedSet = new Set([...owners.keys(), ...clients.filter((c) => c.class === 'linked' || c.class === 'circular').map((c) => c.account)]);
  const costs = sum(out.filter((e) => !linkedSet.has(e.to)).map((e) => e.amount));
  const internal = sum(out.filter((e) => linkedSet.has(e.to)).map((e) => e.amount));
  const fees = primary === HBAR ? x.networkFees : 0;
  const incClients = clients.filter((c) => (c.amounts[primary] || 0) > 0);
  const top = incClients[0];
  const topPct = top ? pct(top.amounts[primary]) : 0;
  const recurring = incClients.filter((c) => c.payments.filter((p) => p.asset === primary).length >= rules.signals.recurringMinPayments).length;
  const thirdClients = incClients.filter((c) => c.class === 'third').length;

  const metrics = {
    primaryAsset: { id: primary, symbol: asset.symbol, decimals: asset.decimals },
    incomeTxCount: new Set(inc.map((e) => e.ts)).size,
    totalTxExamined: x.txCount,
    income: unit(totalIncome),
    incomeThirdParty: unit(byClass.third),
    costs: unit(costs),
    networkFees: unit(fees),
    internalTransfers: unit(internal),
    margin: unit(totalIncome - costs - fees),
    thirdPartyMargin: unit(byClass.third - costs - fees),
    ownerContributions: unit(sum(x.ownerContributions.filter((e) => e.asset === primary).map((e) => e.amount))),
    ownerContributionsTxCount: x.ownerContributions.length,
    uniqueClients: incClients.length,
    thirdPartyClients: thirdClients,
    recurringClients: recurring,
    topClient: top ? { account: top.account, pct: topPct, class: top.class } : null,
    pct: pcts,
    byClass: Object.fromEntries(Object.entries(byClass).map(([k, v]) => [k, unit(v)])),
    otherAssets: Object.values(assetInfo)
      .filter((a) => a.id !== primary)
      .map((a) => ({
        id: a.id,
        symbol: a.symbol,
        income: unit(sum(x.income.filter((e) => e.asset === a.id).map((e) => e.amount)), a),
        costs: unit(sum(x.outflows.filter((e) => e.asset === a.id).map((e) => e.amount)), a),
        incomeTxCount: new Set(x.income.filter((e) => e.asset === a.id).map((e) => e.ts)).size,
      }))
      .filter((a) => a.income || a.costs),
  };

  const verdict = decideVerdict(metrics, rules);
  verdict.score = computeScore(metrics, rules, verdict.code);
  verdict.summary = verdictSummary(verdict.code, metrics, rules, clients);

  // ---- hallazgos (evidencia, no acusación)
  const findings = [];
  const ev = (tsList, note) => uniq(tsList).slice(0, MAX_EVIDENCE).map((ts) => ({ consensusTimestamp: ts, url: txUrl(ts), note }));
  const circ = clients.filter((c) => c.class === 'circular');
  if (circ.length) {
    findings.push({
      id: 'circular_flows',
      kind: 'circular',
      severity: 'high',
      title: 'Flujos circulares',
      text: `${circ.length} contraparte(s) pagaron al agente con fondos que salieron del propio agente (${pcts.circular} % de los ingresos en ${asset.symbol}).`,
      accounts: circ.map((c) => ({ account: c.account, url: accUrl(c.account), path: c.path, signal: c.signals[0]?.text })),
      evidence: ev(circ.flatMap((c) => c.evidence), 'Transferencia del ciclo'),
    });
  }
  const linked = clients.filter((c) => c.class === 'linked');
  if (linked.length) {
    findings.push({
      id: 'owner_linked',
      kind: 'linked',
      severity: 'medium',
      title: 'Ingresos vinculados al dueño',
      text: `${linked.length} contraparte(s) son del dueño o fueron fondeadas por él (${pcts.linkedOnly} % de los ingresos).`,
      accounts: linked.map((c) => ({ account: c.account, url: accUrl(c.account), path: c.path || null, signal: c.signals[0]?.text })),
      evidence: ev([...linked.flatMap((c) => c.evidence), ...linked.flatMap((c) => c.payments.map((p) => p.ts))], 'Fondeo o pago vinculado'),
    });
  }
  const unv = clients.filter((c) => c.class === 'unverified');
  if (unv.length) {
    findings.push({
      id: 'no_history',
      kind: 'insufficient',
      severity: 'low',
      title: 'Contrapartes sin historial propio',
      text: `${unv.length} contraparte(s) se crearon poco antes de pagar y casi no tienen otra actividad. Se cuentan como evidencia insuficiente, no como vinculadas.`,
      accounts: unv.map((c) => ({ account: c.account, url: accUrl(c.account), signal: c.signals[0]?.text })),
      evidence: ev(unv.flatMap((c) => c.payments.map((p) => p.ts)), 'Pago de cuenta sin historial'),
    });
  }
  if (top && topPct > rules.verdict.verifiedMaxTopClientPct && incClients.length > 0) {
    findings.push({
      id: 'concentration',
      kind: 'concentration',
      severity: 'low',
      title: 'Concentración en un cliente',
      text: `El mayor cliente aporta el ${topPct} % de los ingresos (umbral: ${rules.verdict.verifiedMaxTopClientPct} %).`,
      accounts: [{ account: top.account, url: accUrl(top.account), signal: CLASS_LABEL[top.class] }],
      evidence: ev(top.payments.map((p) => p.ts), 'Pago del mayor cliente'),
    });
  }
  if (totalIncome > 0 && metrics.margin < 0) {
    findings.push({
      id: 'negative_margin',
      kind: 'margin',
      severity: 'low',
      title: 'Margen negativo',
      text: `Los costos y comisiones superan a los ingresos en la ventana (${metrics.margin} ${asset.symbol}).`,
      accounts: [],
      evidence: ev(out.slice(0, MAX_EVIDENCE).map((e) => e.ts), 'Pago saliente'),
    });
  }
  if (x.ownerContributions.length) {
    findings.push({
      id: 'owner_capital',
      kind: 'info',
      severity: 'info',
      title: 'Aportes del dueño',
      text: `${x.ownerContributions.length} transferencia(s) directas del creador o de cuentas declaradas del dueño (${metrics.ownerContributions} ${asset.symbol}). Son aportes de capital y no cuentan como ingresos.`,
      accounts: uniq(x.ownerContributions.map((e) => e.from)).map((a) => ({ account: a, url: accUrl(a) })),
      evidence: ev(x.ownerContributions.map((e) => e.ts), 'Aporte del dueño'),
    });
  }
  const ownersList = [...owners].map(([account, o]) => ({
    account,
    reason: o.reason,
    text: o.reason === 'declared' ? 'Declarada por el solicitante' : o.reason === 'creator' ? 'Creó o fondeó la cuenta del agente' : 'Comparte llave pública con el agente',
    url: accUrl(account),
    evidence: o.evidence.map((ts) => ({ consensusTimestamp: ts, url: txUrl(ts) })),
  }));

  // ---- tabla de ingresos (todas las clases)
  const rows = x.income
    .slice()
    .sort((a, b) => b.tsNum - a.tsNum)
    .slice(0, MAX_INCOME_ROWS)
    .map((e) => {
      const c = clients.find((k) => k.account === e.from);
      const a = assetInfo[e.asset];
      return {
        consensusTimestamp: e.ts,
        transactionId: e.txId,
        url: txUrl(e.ts),
        counterparty: e.from,
        amount: unit(e.amount, a),
        asset: a.symbol,
        class: c?.class || 'unanalyzed',
        signal: e.viaFacilitator ? `Pago x402 de servicio (facilitador ${e.viaFacilitator}) · ${c?.signals[0]?.text || ''}`.replace(/ · $/, '') : c?.signals[0]?.text || '',
      };
    });

  const limitsText = [
    'El scoring es por reglas (sin aprendizaje automático) y puede producir falsos positivos y falsos negativos.',
    `Se rastrea el origen de fondos de cada contraparte hasta ${rules.maxHops} saltos hacia atrás usando sus primeros ${rules.signals.funderSampleCredits} créditos; vínculos más profundos o posteriores pueden no detectarse.`,
    'El dueño se infiere por la cuenta que creó al agente, por cuentas con la misma llave pública y por las cuentas que declare el solicitante. Un dueño que usa cuentas sin relación visible en cadena no se detecta.',
    `Las cuentas que fondean a ${rules.signals.hubMinDistinctRecipients} o más cuentas distintas (faucets, facilitadores x402, exchanges) se tratan como concentradoras y no generan vínculo.`,
    'Los porcentajes se calculan sobre el activo principal; los demás activos se listan aparte.',
    'Solo se usa información pública de Mirror Node. El dictamen describe flujos de fondos observables, no la intención de ninguna persona.',
    ...x.partialNotes,
  ];

  const report = {
    schema: x.schema,
    engineVersion: x.engineVersion,
    methodologyVersion: rules.version,
    generatedAt: new Date(x.now).toISOString(),
    network,
    subject: {
      account: A,
      url: accUrl(A),
      createdAt: info.createdTs ? new Date(tsNum(info.createdTs) * 1000).toISOString() : null,
      keyType: info.keyType,
      deleted: info.deleted,
    },
    window: {
      days: rules.windowDays,
      from: new Date(coveredFromSec * 1000).toISOString(),
      to: new Date(nowSec * 1000).toISOString(),
      requestedFrom: new Date(fromSec * 1000).toISOString(),
      effectiveDays: Math.round((nowSec - coveredFromSec) / DAY),
      complete: !x.truncated,
    },
    owners: { declared: x.declaredOwners, detected: ownersList },
    verdict,
    metrics,
    clients: clients.map((c) => ({
      account: c.account,
      url: accUrl(c.account),
      class: c.class,
      label: CLASS_LABEL[c.class],
      income: unit(c.amounts[primary] || 0),
      payments: c.payments.length,
      recurring: c.payments.length >= rules.signals.recurringMinPayments,
      firstPayment: c.firstTs,
      lastPayment: c.lastTs,
      signals: c.signals.map((s) => s.text),
      path: c.path || null,
    })),
    findings,
    incomeTransactions: rows,
    incomeTransactionsTotal: x.income.length,
    thresholds: {
      windowDays: rules.windowDays,
      maxHops: rules.maxHops,
      verdict: rules.verdict,
      signals: rules.signals,
      score: rules.score,
    },
    limits: {
      partial: x.truncated || x.partialNotes.length > 0,
      mirrorRequests: x.budget?.used ?? null,
      notes: limitsText,
    },
    disclaimer:
      'Informe generado por reglas sobre datos públicos de Hedera (Mirror Node). Los hallazgos son evidencia enlazada, no acusaciones. El método puede producir falsos positivos; la metodología y los umbrales están publicados en el repositorio.',
  };
  report.integrity = { algorithm: 'sha256', canonicalization: 'JCS (claves ordenadas, sin espacios)', excludes: ['integrity'], hash: reportHash(report) };
  return report;
}

function verdictSummary(code, m, rules, clients) {
  const days = rules.windowDays;
  const flagged = clients.filter((c) => c.class !== 'third').length;
  if (code === 'none') return `La cuenta no tiene ingresos en los últimos ${days} días. No hay nada que juzgar todavía.`;
  if (code === 'verified') return `Dictamen: Verificado. El ${fmt(m.pct.third)} % de los ingresos de los últimos ${days} días procede de terceros sin vínculo detectable con el dueño.`;
  if (code === 'partial') {
    if (flagged) return `Dictamen: Parcial. El ${fmt(m.pct.third)} % de los ingresos procede de terceros; el resto pasa por cuentas vinculadas al dueño o con evidencia insuficiente. Revisa las ${flagged} contrapartes marcadas.`;
    return `Dictamen: Parcial. El ${fmt(m.pct.third)} % de los ingresos procede de terceros, pero la base es estrecha: ${m.thirdPartyClients} cliente(s) tercero(s) y el mayor aporta el ${fmt(m.topClient?.pct ?? 0)} %.`;
  }
  const circ = clients.filter((c) => c.class === 'circular');
  const maxHops = Math.max(2, ...circ.map((c) => c.hops || 2));
  if (m.pct.circular >= rules.verdict.suspectMinCircularPct)
    return `Dictamen: Sospechoso. El ${fmt(m.pct.circular)} % de los ingresos retorna al origen en ${maxHops} saltos o menos (flujo circular). Solo el ${fmt(m.pct.third)} % procede de terceros independientes.`;
  return `Dictamen: Sospechoso. El ${fmt(m.pct.linked)} % de los ingresos procede de cuentas vinculadas al dueño o de flujos circulares. Solo el ${fmt(m.pct.third)} % procede de terceros independientes.`;
}

const fmt = (n) => String(n).replace('.', ',');
const sum = (a) => a.reduce((s, v) => s + v, 0);
const uniq = (a) => [...new Set(a.filter(Boolean))];
function round(n, d) {
  const f = 10 ** Math.min(d, 8);
  return Math.round(n * f) / f;
}
