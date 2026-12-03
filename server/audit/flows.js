// Normaliza una transacción de Mirror Node en flujos por activo, sin comisiones de red.
import { isSystemAccount } from '../lib/ids.js';

export const HBAR = 'HBAR';

export function payerOf(tx) {
  const m = /^(0\.0\.\d+)[-@]/.exec(tx.transaction_id || '');
  return m ? m[1] : null;
}

export const tsNum = (ts) => (ts ? Number(ts) : 0);

/**
 * Devuelve Map<asset, Map<account, delta>> con las comisiones de red descontadas del pagador
 * y sin cuentas de sistema (nodos, 0.0.98, 0.0.800, 0.0.801…).
 */
export function assetDeltas(tx) {
  const out = new Map();
  if (tx.result && tx.result !== 'SUCCESS') return out;
  const payer = payerOf(tx);
  const fee = Number(tx.charged_tx_fee) || 0;

  const hbar = new Map();
  for (const t of tx.transfers || []) {
    hbar.set(t.account, (hbar.get(t.account) || 0) + Number(t.amount));
  }
  if (payer && hbar.has(payer)) hbar.set(payer, hbar.get(payer) + fee);
  // Las recompensas de staking se pagan desde 0.0.800: no son ingresos de clientes.
  for (const s of tx.staking_reward_transfers || []) {
    if (hbar.has(s.account)) hbar.set(s.account, hbar.get(s.account) - Number(s.amount));
  }
  cleanup(hbar);
  if (hbar.size) out.set(HBAR, hbar);

  for (const t of tx.token_transfers || []) {
    if (!out.has(t.token_id)) out.set(t.token_id, new Map());
    const m = out.get(t.token_id);
    m.set(t.account, (m.get(t.account) || 0) + Number(t.amount));
  }
  for (const [asset, m] of out) {
    if (asset === HBAR) continue;
    cleanup(m);
    if (!m.size) out.delete(asset);
  }
  return out;
}

function cleanup(m) {
  for (const [acc, v] of m) if (v === 0 || isSystemAccount(acc)) m.delete(acc);
}

/**
 * Para la cuenta `subject`, devuelve los movimientos de la transacción por activo:
 * [{asset, delta, parties: [{account, amount}]}]  (parties = contrapartes con signo contrario, prorrateadas).
 */
export function subjectMovements(tx, subject) {
  const res = [];
  for (const [asset, m] of assetDeltas(tx)) {
    const delta = m.get(subject) || 0;
    if (!delta) continue;
    const sign = delta > 0 ? -1 : 1; // si recibe, las contrapartes son las que envían
    const others = [...m].filter(([acc, v]) => acc !== subject && Math.sign(v) === sign);
    const total = others.reduce((s, [, v]) => s + Math.abs(v), 0);
    const parties = total
      ? others.map(([account, v]) => ({ account, amount: (Math.abs(v) / total) * Math.abs(delta) }))
      : [];
    res.push({ asset, delta, parties });
  }
  return res;
}

/** Cuentas que enviaron valor (cualquier activo) en la transacción, excluyendo `except`. */
export function sendersOf(tx, except) {
  const s = new Set();
  for (const [, m] of assetDeltas(tx)) for (const [acc, v] of m) if (v < 0 && acc !== except) s.add(acc);
  return [...s];
}
/** Cuentas que recibieron valor en la transacción, excluyendo `except`. */
export function receiversOf(tx, except) {
  const s = new Set();
  for (const [, m] of assetDeltas(tx)) for (const [acc, v] of m) if (v > 0 && acc !== except) s.add(acc);
  return [...s];
}
/** ¿`account` recibió valor en esta transacción? */
export function credits(tx, account) {
  for (const [, m] of assetDeltas(tx)) if ((m.get(account) || 0) > 0) return true;
  return false;
}
