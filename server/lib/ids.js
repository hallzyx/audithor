// Validación estricta de identificadores. Toda entrada de usuario pasa por aquí antes de tocar la red.
const ACCOUNT_RE = /^0\.0\.(\d{1,12})(?:-[a-z]{5})?$/;
const TX_TS_RE = /^\d{1,12}\.\d{1,9}$/;
const HASH_RE = /^[0-9a-f]{64}$/;

/** Devuelve "0.0.N" normalizado o null. Solo shard 0 / realm 0 (Hedera hoy). */
export function normalizeAccountId(input) {
  if (typeof input !== 'string' || input.length > 40) return null;
  const m = input.trim().toLowerCase().match(ACCOUNT_RE);
  if (!m) return null;
  const n = BigInt(m[1]);
  if (n === 0n || n >= 2n ** 38n) return null; // límite de num de entidad que acepta Mirror Node
  return `0.0.${n}`;
}
export const isAccountId = (s) => normalizeAccountId(s) !== null;
export const accountNum = (id) => Number(id.split('.')[2]);
export const isTimestamp = (s) => typeof s === 'string' && TX_TS_RE.test(s);
export const isSha256Hex = (s) => typeof s === 'string' && HASH_RE.test(s);

/** Cuentas de sistema/red (nodos, tesorería, cobro de comisiones, recompensas de staking): no son contrapartes. */
export function isSystemAccount(id) {
  const n = accountNum(id);
  return Number.isFinite(n) && n <= 1000;
}

/** Nombre ENS razonable (P1): etiquetas a-z0-9-, termina en .eth. */
export function normalizeEnsName(input) {
  if (typeof input !== 'string' || input.length > 255) return null;
  const s = input.trim().toLowerCase();
  if (!/^([a-z0-9-]{1,63}\.)+eth$/.test(s)) return null;
  return s;
}
