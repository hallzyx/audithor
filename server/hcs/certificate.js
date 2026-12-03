// Piedra rúnica en HCS: mensaje compacto y versionado (audithor.cert/v1) con el hash SHA-256
// del informe canónico. Cualquiera puede verificarlo leyendo Mirror Node, sin confiar en Audithor.
import { canonicalize, reportHash } from '../lib/canonical.js';
import { HCS_SCHEMA } from '../config.js';
import { isAccountId, isSha256Hex } from '../lib/ids.js';

export const MAX_HCS_BYTES = 1024; // un solo chunk

/** Construye el mensaje HCS (objeto) a partir del informe. */
export function buildCertMessage(report, reportUrl) {
  const msg = {
    schema: HCS_SCHEMA,
    app: 'audithor',
    account: report.subject.account,
    network: report.network,
    verdict: report.verdict.code,
    thirdPct: report.metrics.pct.third,
    linkedPct: report.metrics.pct.linked,
    score: report.verdict.score,
    window: { from: report.window.from, to: report.window.to },
    reportHash: report.integrity.hash,
    reportUrl,
    engine: report.engineVersion,
    issuedAt: report.generatedAt,
  };
  const bytes = Buffer.byteLength(canonicalize(msg));
  if (bytes > MAX_HCS_BYTES) throw new Error(`Mensaje HCS demasiado grande (${bytes} B)`);
  return msg;
}

export function encodeCertMessage(msg) {
  return canonicalize(msg);
}

/** Valida la forma de un mensaje leído de HCS. Devuelve {ok, msg, error}. */
export function parseCertMessage(text) {
  let msg;
  try {
    msg = JSON.parse(text);
  } catch {
    return { ok: false, error: 'El mensaje no es JSON.' };
  }
  if (msg?.schema !== HCS_SCHEMA) return { ok: false, error: `Esquema desconocido: ${String(msg?.schema).slice(0, 40)}` };
  if (!isAccountId(msg.account)) return { ok: false, error: 'Cuenta inválida en el mensaje.' };
  if (!isSha256Hex(msg.reportHash)) return { ok: false, error: 'Hash inválido en el mensaje.' };
  if (!['verified', 'partial', 'suspect', 'none'].includes(msg.verdict)) return { ok: false, error: 'Dictamen inválido en el mensaje.' };
  return { ok: true, msg };
}

/**
 * Compara un informe con su piedra. Recalcula el hash del informe canónico.
 * @returns {{ok:boolean, checks: {name:string, ok:boolean, detail:string}[]}}
 */
export function verifyReportAgainstMessage(report, msg) {
  const recomputed = reportHash(report);
  const checks = [
    { name: 'hash', ok: recomputed === msg.reportHash, detail: `SHA-256 recalculado ${recomputed.slice(0, 12)}… vs grabado ${msg.reportHash.slice(0, 12)}…` },
    { name: 'integrity', ok: report.integrity?.hash === recomputed, detail: 'El hash declarado en el informe coincide con su contenido.' },
    { name: 'account', ok: report.subject?.account === msg.account, detail: `Cuenta ${msg.account}` },
    { name: 'verdict', ok: report.verdict?.code === msg.verdict, detail: `Dictamen ${msg.verdict}` },
    { name: 'thirdPct', ok: report.metrics?.pct?.third === msg.thirdPct, detail: `Terceros ${msg.thirdPct} %` },
  ];
  return { ok: checks.every((c) => c.ok), recomputed, checks };
}
