// x402 v2 sobre HTTP (transporte oficial): 402 + PAYMENT-REQUIRED, PAYMENT-SIGNATURE, PAYMENT-RESPONSE.
// Esquema `exact` de Hedera: amount en tinybars para HBAR (asset "0.0.0") o unidad mínima de un token HTS.

export const H_REQUIRED = 'PAYMENT-REQUIRED';
export const H_SIGNATURE = 'PAYMENT-SIGNATURE';
export const H_RESPONSE = 'PAYMENT-RESPONSE';
export const H_SIGNATURE_V1 = 'X-PAYMENT';

export const b64json = (obj) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64');
export function fromB64json(s) {
  if (typeof s !== 'string' || s.length > 32_000) throw new Error('Cabecera de pago inválida');
  return JSON.parse(Buffer.from(s, 'base64').toString('utf8'));
}

export const caip2 = (network) => `hedera:${network}`;

/** PaymentRequirements para una auditoría. */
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

/** Comprueba que el payload del cliente acepta exactamente nuestros requisitos (antes de llamar al facilitador). */
export function matchesRequirements(payload, req) {
  const a = payload?.accepted;
  if (payload?.x402Version !== 2) return 'invalid_x402_version';
  if (!a) return 'invalid_payload';
  for (const k of ['scheme', 'network', 'amount', 'asset', 'payTo']) if (String(a[k]) !== String(req[k])) return `requirements_mismatch_${k}`;
  if (typeof payload?.payload?.transaction !== 'string' || payload.payload.transaction.length > 20_000) return 'invalid_exact_hedera_payload';
  return null;
}
