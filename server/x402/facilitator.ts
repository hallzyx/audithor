// Facilitator interface (x402 v2) + HTTP implementation for Blocky402 on Hedera testnet.
//
// Format confirmed against the official specification (x402-foundation/x402: specs/x402-specification-v2.md,
// specs/schemes/exact/scheme_exact_hedera.md) and against GET https://api.testnet.blocky402.com/supported
// (2026-12-03: kinds includes {x402Version:2, scheme:"exact", network:"hedera:testnet", extra:{feePayer:"0.0.7162784"}}).
//   POST /verify  {x402Version:2, paymentPayload, paymentRequirements} -> {isValid, invalidReason?, payer?}
// POST /settle  (same body)                                       -> {success, errorReason?, transaction|transactionId, network, payer}
// Verified against the real facilitator: a real HBAR settlement on testnet (verify -> audit -> settle).

/**
 * @typedef {object} Facilitator
 * @property {() => Promise<object>} supported
 * @property {(payload: object, requirements: object) => Promise<{isValid: boolean, invalidReason?: string, payer?: string}>} verify
 * @property {(payload: object, requirements: object) => Promise<{success: boolean, errorReason?: string, transaction?: string, network?: string, payer?: string}>} settle
 */

export class HttpFacilitator {
  base: string;
  fetch: typeof fetch;
  timeoutMs: number;
  cachedSupported: { v: any; exp: number } | null = null;
  constructor({ baseUrl, fetchImpl = globalThis.fetch, timeoutMs = 30_000 }) {
    const u = new URL(baseUrl);
    if (u.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname)) throw new Error('El facilitador x402 debe usar https');
    this.base = u.toString().replace(/\/+$/, '');
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
  }
  async #call(method: string, path: string, body?: unknown): Promise<any> {
    const res = await this.fetch(this.base + path, {
      method,
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const text = await res.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      json = { error: text.slice(0, 200) };
    }
    if (!res.ok && !('isValid' in json) && !('success' in json)) {
      throw Object.assign(new Error(`Facilitator responded ${res.status}`), { code: 'facilitator_error', detail: json });
    }
    return json;
  }
  async supported() {
    if (this.cachedSupported && this.cachedSupported.exp > Date.now()) return this.cachedSupported.v;
    const v = await this.#call('GET', '/supported');
    this.cachedSupported = { v, exp: Date.now() + 10 * 60_000 };
    return v;
  }
  /** feePayer advertised by the facilitator for a CAIP-2 network (e.g. hedera:testnet). */
  async feePayerFor(network) {
    const s = await this.supported();
    const kind = (s.kinds || []).find((k) => k.network === network && k.scheme === 'exact' && k.x402Version === 2);
    return kind?.extra?.feePayer || null;
  }
  verify(paymentPayload, paymentRequirements) {
    return this.#call('POST', '/verify', { x402Version: 2, paymentPayload, paymentRequirements });
  }
  settle(paymentPayload, paymentRequirements) {
    return this.#call('POST', '/settle', { x402Version: 2, paymentPayload, paymentRequirements });
  }
}
