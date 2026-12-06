// Canonical JSON (RFC 8785 / JCS style) + SHA-256. Deterministic between Node and the browser:
// keys sorted by UTF-16 code, no whitespace, numbers using ECMAScript serialization.
// Keep identical to web/src/lib/canonical.ts (checked by test/unit/canonical-hcs.test.js).
import { createHash } from 'node:crypto';

export function canonicalize(value) {
  if (value === null || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Non-finite number in canonical JSON');
    return JSON.stringify(value);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map((v) => canonicalize(v === undefined ? null : v)).join(',') + ']';
  if (typeof value === 'object') {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalize(value[k])).join(',') + '}';
  }
  throw new TypeError(`Tipo no serializable: ${typeof value}`);
}

export function sha256Hex(str) {
  return createHash('sha256').update(str, 'utf8').digest('hex');
}

/** Report hash: SHA-256 of the report's canonical JSON WITHOUT the `integrity` block. */
export function reportHash(report) {
  const { integrity, ...body } = report;
  return sha256Hex(canonicalize(body));
}
