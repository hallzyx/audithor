// x402 v2 sobre HTTP (transporte oficial): 402 + PAYMENT-REQUIRED, PAYMENT-SIGNATURE, PAYMENT-RESPONSE.
// Hedera `exact` scheme: amount in tinybars for HBAR (asset "0.0.0") or the smallest unit of an HTS token.

export const H_REQUIRED = 'PAYMENT-REQUIRED';
export const H_SIGNATURE = 'PAYMENT-SIGNATURE';
export const H_RESPONSE = 'PAYMENT-RESPONSE';
export const H_SIGNATURE_V1 = 'X-PAYMENT';

export const b64json = (obj) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64');
export function fromB64json(s) {
  if (typeof s !== 'string' || s.length > 32_000) throw new Error('Invalid payment header');
  return JSON.parse(Buffer.from(s, 'base64').toString('utf8'));
}

export const caip2 = (network) => `hedera:${network}`;

/** PaymentRequirements for an audit. */
export function buildRequirements(x402, { network, feePayer }) {
  return {
    scheme: 'exact',
    network: caip2(network),
    amount: String(x402.amount),
    asset: x402.asset,
    payTo: x402.payTo,
    maxTimeoutSeconds: x402.maxTimeoutSeconds,
    extra: { feePayer },
  };
}

export function buildPaymentRequired({ requirements, resourceUrl, error, description }) {
  return {
    x402Version: 2,
    error,
    resource: { url: resourceUrl, description, mimeType: 'application/json' },
    accepts: [requirements],
  };
}

/** Checks that the client payload accepts exactly our requirements (before calling the facilitator). */
export function matchesRequirements(payload, req) {
  const a = payload?.accepted;
  if (payload?.x402Version !== 2) return 'invalid_x402_version';
  if (!a) return 'invalid_payload';
  for (const k of ['scheme', 'network', 'amount', 'asset', 'payTo']) if (String(a[k]) !== String(req[k])) return `requirements_mismatch_${k}`;
  if (typeof payload?.payload?.transaction !== 'string' || payload.payload.transaction.length > 20_000) return 'invalid_exact_hedera_payload';
  return null;
}
