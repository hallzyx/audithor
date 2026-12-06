// Rune stone on HCS: compact, versioned message (audithor.cert/v1) with the SHA-256 hash
// of the canonical report. Anyone can verify it by reading Mirror Node, without trusting Audithor.
import { canonicalize, reportHash } from '../lib/canonical.js';
import { HCS_SCHEMA } from '../config.js';
import { isAccountId, isSha256Hex } from '../lib/ids.js';

export const MAX_HCS_BYTES = 1024; // a single chunk

/** Builds the HCS message (object) from the report. */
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

/** Validates the shape of a message read from HCS. Returns {ok, msg, error}. */
export function parseCertMessage(text) {
  let msg;
  try {
    msg = JSON.parse(text);
  } catch {
    return { ok: false, error: 'El mensaje no es JSON.' };
  }
  if (msg?.schema !== HCS_SCHEMA) return { ok: false, error: `Esquema desconocido: ${String(msg?.schema).slice(0, 40)}` };
  if (!isAccountId(msg.account)) return { ok: false, error: 'Invalid account in the message.' };
  if (!isSha256Hex(msg.reportHash)) return { ok: false, error: 'Invalid hash in the message.' };
  if (!['verified', 'partial', 'suspect', 'none'].includes(msg.verdict)) return { ok: false, error: 'Invalid verdict in the message.' };
  return { ok: true, msg };
}

/**
 * Compares a report with its stone. Recomputes the canonical report hash.
 * @returns {{ok:boolean, checks: {name:string, ok:boolean, detail:string}[]}}
 */
export function verifyReportAgainstMessage(report, msg) {
  const recomputed = reportHash(report);
  const checks = [
    { name: 'hash', ok: recomputed === msg.reportHash, detail: `SHA-256 recalculado ${recomputed.slice(0, 12)}… vs grabado ${msg.reportHash.slice(0, 12)}…` },
    { name: 'integrity', ok: report.integrity?.hash === recomputed, detail: 'El hash declarado en el informe coincide con su contenido.' },
    { name: 'account', ok: report.subject?.account === msg.account, detail: `Account ${msg.account}` },
    { name: 'verdict', ok: report.verdict?.code === msg.verdict, detail: `Verdict ${msg.verdict}` },
    { name: 'thirdPct', ok: report.metrics?.pct?.third === msg.thirdPct, detail: `Terceros ${msg.thirdPct} %` },
  ];
  return { ok: checks.every((c) => c.ok), recomputed, checks };
}
