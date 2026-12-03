// Pruebas de la API con datos SINTÉTICOS y un facilitador x402 falso (sin red).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../../server/config.js';
import { createServices } from '../../server/services.js';
import { buildApp } from '../../server/app.js';
import { SCENARIOS, NOW_MS } from '../fixtures/synthetic-ledger.js';
import { fromB64json, b64json } from '../../server/x402/payment.js';
import { reportHash } from '../../server/lib/canonical.js';

let dir;
const mkApp = async (env = {}, facilitator) => {
  const d = await mkdtemp(path.join(dir, 'app-'));
  const cfg = loadConfig({ DATA_DIR: d, PUBLIC_BASE_URL: 'http://test.local', AUDIT_RATE_LIMIT_PER_MIN: '1000', ...env });
  const { L } = SCENARIOS.wash();
  const svc = await createServices(cfg, { ledgerFactory: () => L, now: () => NOW_MS, facilitator });
  return buildApp(svc, { logger: false });
};
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'audithor-test-'));
});
after(async () => rm(dir, { recursive: true, force: true }));

test('auditoría sin x402: 201, informe con hash válido, piedra pendiente de configurar', async () => {
  const app = await mkApp();
  const res = await app.inject({ method: 'POST', url: '/api/audits', payload: { account: '0.0.3001', consent: true, listed: true } });
  assert.equal(res.statusCode, 201);
  const body = res.json();
  assert.equal(body.report.verdict.code, 'suspect');
  assert.equal(reportHash(body.report), body.hash);
  assert.equal(body.certificate.status, 'pending_config');
  assert.equal(body.certificate.message.reportHash, body.hash);
  const get = await app.inject({ url: `/api/reports/${body.hash}` });
  assert.equal(get.json().integrity.hash, body.hash);
  const hall = await app.inject({ url: '/api/hall' });
  assert.equal(hall.json().stones[0].account, '0.0.3001');
  await app.close();
});

test('validación estricta, consentimiento y cabeceras de seguridad', async () => {
  const app = await mkApp();
  for (const account of ['0.0.abc', '1.2.3', '0.0.0', '0.0.1; rm -rf', 'x'.repeat(41)]) {
    const r = await app.inject({ method: 'POST', url: '/api/audits', payload: { account, consent: true } });
    assert.equal(r.statusCode, 400, account);
  }
  const noConsent = await app.inject({ method: 'POST', url: '/api/audits', payload: { account: '0.0.3001' } });
  assert.equal(noConsent.json().error.code, 'consent_required');
  const extra = await app.inject({ method: 'POST', url: '/api/audits', payload: { account: '0.0.3001', consent: true, evil: 1 } });
  assert.equal(extra.statusCode, 400);
  const big = await app.inject({ method: 'POST', url: '/api/audits', headers: { 'content-type': 'application/json' }, payload: JSON.stringify({ account: '0.0.1', pad: 'x'.repeat(20000) }) });
  assert.equal(big.statusCode, 413);
  const h = await app.inject({ url: '/api/health' });
  assert.match(h.headers['content-security-policy'], /default-src 'self'/);
  assert.equal(h.headers['x-content-type-options'], 'nosniff');
  assert.equal(h.headers['access-control-allow-origin'], undefined, 'CORS cerrado por defecto');
  const cfg = await app.inject({ url: '/api/config' });
  assert.ok(!JSON.stringify(cfg.json()).toLowerCase().includes('key'), 'la config pública no expone llaves');
  const nf = await app.inject({ url: '/no-existe' });
  assert.equal(nf.statusCode, 404);
  await app.close();
});

test('x402: primera gratis, luego 402 con PAYMENT-REQUIRED; verify+settle liquidan', async () => {
  const calls = [];
  const facilitator = {
    feePayerFor: async () => '0.0.7162784',
    verify: async (p, r) => (calls.push(['verify', p, r]), { isValid: true, payer: '0.0.9999' }),
    settle: async (p, r) => (calls.push(['settle', p, r]), { success: true, transactionId: '0.0.7162784@1796000000.000000001', network: 'hedera:testnet', payer: '0.0.9999' }),
  };
  const app = await mkApp({ X402_ENABLED: 'true', X402_PAY_TO: '0.0.4242', X402_AMOUNT: '50000000' }, facilitator);
  const first = await app.inject({ method: 'POST', url: '/api/audits', payload: { account: '0.0.3001', consent: true, publish: false } });
  assert.equal(first.statusCode, 201);
  assert.equal(first.json().payment.status, 'free_first_audit');

  const second = await app.inject({ method: 'POST', url: '/api/audits', payload: { account: '0.0.3001', consent: true, publish: false } });
  assert.equal(second.statusCode, 402);
  const pr = fromB64json(second.headers['payment-required']);
  assert.equal(pr.x402Version, 2);
  assert.deepEqual(pr.accepts[0], { scheme: 'exact', network: 'hedera:testnet', amount: '50000000', asset: '0.0.0', payTo: '0.0.4242', maxTimeoutSeconds: 180, extra: { feePayer: '0.0.7162784' } });

  const payload = { x402Version: 2, resource: pr.resource, accepted: pr.accepts[0], payload: { transaction: 'AAAA' } };
  const paid = await app.inject({ method: 'POST', url: '/api/audits', headers: { 'payment-signature': b64json(payload) }, payload: { account: '0.0.3001', consent: true, publish: false } });
  assert.equal(paid.statusCode, 201);
  assert.equal(paid.json().payment.status, 'settled');
  assert.match(paid.json().payment.hashscanUrl, /hashscan\.io\/testnet\/transaction\//);
  assert.equal(fromB64json(paid.headers['payment-response']).success, true);
  assert.deepEqual(calls.map((c) => c[0]), ['verify', 'settle']);

  // payload que no coincide con los requisitos: no se llama al facilitador
  const bad = { ...payload, accepted: { ...payload.accepted, amount: '1' } };
  const r = await app.inject({ method: 'POST', url: '/api/audits', headers: { 'payment-signature': b64json(bad) }, payload: { account: '0.0.3001', consent: true } });
  assert.equal(r.statusCode, 402);
  assert.match(r.json().message, /requirements_mismatch_amount/);
  assert.equal(calls.length, 2);
  await app.close();
});

test('x402: settle fallido → 402 y no se entrega el informe', async () => {
  const facilitator = {
    feePayerFor: async () => '0.0.7162784',
    verify: async () => ({ isValid: true }),
    settle: async () => ({ success: false, errorReason: 'insufficient_funds' }),
  };
  const app = await mkApp({ X402_ENABLED: 'true', X402_PAY_TO: '0.0.4242', X402_FREE_FIRST: 'false' }, facilitator);
  const pr = fromB64json((await app.inject({ method: 'POST', url: '/api/audits', payload: { account: '0.0.3001', consent: true } })).headers['payment-required']);
  const payload = { x402Version: 2, resource: pr.resource, accepted: pr.accepts[0], payload: { transaction: 'AAAA' } };
  const r = await app.inject({ method: 'POST', url: '/api/audits', headers: { 'payment-signature': b64json(payload) }, payload: { account: '0.0.3001', consent: true } });
  assert.equal(r.statusCode, 402);
  assert.equal(r.json().report, undefined);
  assert.match(r.json().error.message, /No se cobró nada/);
  await app.close();
});
