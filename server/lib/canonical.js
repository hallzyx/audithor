// JSON canónico (estilo RFC 8785 / JCS) + SHA-256. Determinista entre Node y navegador:
// claves ordenadas por código UTF-16, sin espacios, números con la serialización de ECMAScript.
// Mantener idéntico a public/js/canonical.js (lo verifica test/unit/canonical.test.js).
import { createHash } from 'node:crypto';

export function canonicalize(value) {
  if (value === null || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Número no finito en JSON canónico');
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

/** Hash del informe: SHA-256 del JSON canónico del informe SIN el bloque `integrity`. */
export function reportHash(report) {
  const { integrity, ...body } = report;
  return sha256Hex(canonicalize(body));
}
