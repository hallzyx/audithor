// Canonical JSON + SHA-256 in the browser (WebCrypto). Must produce exactly the same as
// server/lib/canonical.ts; test/unit/canonical.test.js lo comprueba.

/** Serializes a JSON value with sorted keys and no whitespace (RFC 8785 style). */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Non-finite number in canonical JSON');
    return JSON.stringify(value);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map((v) => canonicalize(v === undefined ? null : v)).join(',') + ']';
  if (typeof value === 'object') {
    const o = value as Record<string, unknown>;
    const keys = Object.keys(o).filter((k) => o[k] !== undefined).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalize(o[k])).join(',') + '}';
  }
  throw new TypeError(`Tipo no serializable: ${typeof value}`);
}

/** Hex SHA-256 of a UTF-8 text. */
export async function sha256Hex(str: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Report hash: SHA-256 of the canonical JSON without the `integrity` block. */
export async function reportHash(report: Record<string, any>): Promise<string> {
  const { integrity: _integrity, ...body } = report;
  return sha256Hex(canonicalize(body));
}
