import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalize, sha256Hex, reportHash } from '../../server/lib/canonical.js';
import * as browser from '../../public/js/canonical.js';
import { buildCertMessage, parseCertMessage, verifyReportAgainstMessage, encodeCertMessage, MAX_HCS_BYTES } from '../../server/hcs/certificate.js';
import { normalizeAccountId, isSystemAccount } from '../../server/lib/ids.js';
import { runAudit } from '../../server/audit/engine.js';
import { loadRules } from '../../server/config.js';
import { SCENARIOS, NOW_MS } from '../fixtures/synthetic-ledger.js';

test('JSON canónico: orden de claves irrelevante, sin espacios', () => {
  assert.equal(canonicalize({ b: 1, a: [true, null, 'x'], c: { z: 1.5, y: -0 } }), '{"a":[true,null,"x"],"b":1,"c":{"y":0,"z":1.5}}');
  assert.equal(sha256Hex(canonicalize({ a: 1, b: 2 })), sha256Hex(canonicalize({ b: 2, a: 1 })));
  assert.throws(() => canonicalize({ x: NaN }));
});

const sample = async () => runAudit({ ledger: SCENARIOS.circular().L, account: '0.0.4001', rules: loadRules(), network: 'testnet', hashscanBase: 'https://hashscan.io/testnet', now: NOW_MS });

test('navegador y servidor calculan el mismo hash del informe', async () => {
  const r = await sample();
  assert.equal(browser.canonicalize(r), canonicalize(r));
  assert.equal(await browser.reportHash(r), reportHash(r));
});

test('mensaje HCS compacto, versionado y verificable', async () => {
  const r = await sample();
  const msg = buildCertMessage(r, 'https://audithor.example/api/reports/' + r.integrity.hash);
  const text = encodeCertMessage(msg);
  assert.ok(Buffer.byteLength(text) <= MAX_HCS_BYTES);
  const p = parseCertMessage(text);
  assert.ok(p.ok);
  assert.equal(p.msg.schema, 'audithor.cert/v1');
  assert.ok(verifyReportAgainstMessage(r, p.msg).ok);
  const t = structuredClone(r);
  t.verdict.code = 'verified';
  const v = verifyReportAgainstMessage(t, p.msg);
  assert.equal(v.ok, false);
  assert.equal(v.checks.find((c) => c.name === 'hash').ok, false);
  assert.equal(parseCertMessage('{"schema":"otro"}').ok, false);
  assert.equal(parseCertMessage('no json').ok, false);
});

test('validación de IDs', () => {
  assert.equal(normalizeAccountId(' 0.0.0123 '), '0.0.123');
  assert.equal(normalizeAccountId('0.0.123-abcde'), '0.0.123');
  for (const bad of ['0.0', '1.0.5', '0.0.-1', '0.0.1e3', '0.0.12345678901234', '', null, '0.0.0']) assert.equal(normalizeAccountId(bad), null, String(bad));
  assert.ok(isSystemAccount('0.0.98'));
  assert.ok(!isSystemAccount('0.0.1001'));
});
