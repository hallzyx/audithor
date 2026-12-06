// Engine tests with SYNTHETIC transactions (test/fixtures/synthetic-ledger.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runAudit } from '../../server/audit/engine.js';
import { loadRules } from '../../server/config.js';
import { reportHash } from '../../server/lib/canonical.js';
import { SCENARIOS, NOW_MS } from '../fixtures/synthetic-ledger.js';

const rules = loadRules();
const audit = (L, account, extra = {}) =>
  runAudit({ ledger: L, account, rules, network: 'testnet', hashscanBase: 'https://hashscan.io/testnet', now: NOW_MS, ...extra });

test('honest case → Verified, 100 % third parties, recurring clients and costs', async () => {
  const { L, agent } = SCENARIOS.honest();
  const r = await audit(L, agent);
  assert.equal(r.verdict.code, 'verified', r.verdict.reasons.join(' | '));
  assert.equal(r.metrics.pct.third, 100);
  assert.equal(r.metrics.uniqueClients, 5);
  assert.equal(r.metrics.recurringClients, 5);
  assert.equal(r.metrics.costs, 5);
  assert.ok(r.metrics.networkFees > 0, 'the agent paid fees');
  assert.equal(r.findings.filter((f) => f.kind === 'circular' || f.kind === 'linked').length, 0);
  assert.ok(r.verdict.score >= 80);
  assert.match(r.verdict.summary, /^Verdict: Verified/);
  // network fees and nodes do not appear as clients
  assert.ok(r.clients.every((c) => !['0.0.3', '0.0.98'].includes(c.account)));
});

test('simple wash trading → Suspicious with linked evidence', async () => {
  const { L, agent, owner } = SCENARIOS.wash();
  const r = await audit(L, agent);
  assert.equal(r.verdict.code, 'suspect');
  assert.equal(r.metrics.pct.third, 0);
  assert.equal(r.metrics.pct.linked, 100);
  assert.ok(r.owners.detected.some((o) => o.account === owner && o.reason === 'creator'));
  const f = r.findings.find((x) => x.id === 'owner_linked');
  assert.ok(f, 'there is a linked-accounts finding');
  assert.ok(f.evidence.length > 0);
  for (const e of f.evidence) assert.match(e.url, /^https:\/\/hashscan\.io\/testnet\/transaction\/\d+\.\d+$/);
  assert.ok(r.clients.every((c) => c.signals[0].startsWith('Funded by the owner')));
  assert.equal(r.metrics.ownerContributions, 10);
  assert.ok(r.findings.some((f) => f.id === 'owner_capital'));
});

test('2- and 3-hop circular flow → Suspicious (circular)', async () => {
  const { L, agent, c1, c2 } = SCENARIOS.circular();
  const r = await audit(L, agent);
  assert.equal(r.verdict.code, 'suspect');
  const k1 = r.clients.find((c) => c.account === c1);
  const k2 = r.clients.find((c) => c.account === c2);
  assert.equal(k1.class, 'circular');
  assert.deepEqual(k1.path, [agent, c1, agent]);
  assert.equal(k2.class, 'circular');
  assert.equal(k2.path.length, 4); // agente -> M -> C2 -> agente
  assert.match(k2.signals[0], /Returns to origin in 3 hops/);
  assert.ok(r.metrics.pct.circular > 90);
  assert.match(r.verdict.summary, /circular flow/);
  const fc = r.findings.find((f) => f.id === 'circular_flows');
  assert.ok(fc.evidence.length >= 3);
});

test('client funded by the owner (~40 %) → Partial', async () => {
  const { L, agent, linkedClient } = SCENARIOS.ownerFunded();
  const r = await audit(L, agent);
  assert.equal(r.verdict.code, 'partial', r.verdict.reasons.join(' | '));
  assert.equal(r.clients.find((c) => c.account === linkedClient).class, 'linked');
  assert.ok(r.metrics.pct.third >= 55 && r.metrics.pct.third <= 65, String(r.metrics.pct.third));
});

test('accounts with no history of their own → insufficient evidence → Partial', async () => {
  const { L, agent } = SCENARIOS.noHistory();
  const r = await audit(L, agent);
  assert.equal(r.clients.filter((c) => c.class === 'unverified').length, 3);
  assert.equal(r.verdict.code, 'partial');
  assert.equal(r.metrics.pct.insufficient, 75);
  assert.ok(r.findings.some((f) => f.id === 'no_history'));
});

test('account with no income → No verdict, well-formed empty report', async () => {
  const { L, agent } = SCENARIOS.noIncome();
  const r = await audit(L, agent);
  assert.equal(r.verdict.code, 'none');
  assert.equal(r.verdict.score, null);
  assert.equal(r.metrics.incomeTxCount, 0);
  assert.equal(r.metrics.income, 0);
  assert.equal(r.metrics.costs, 1);
  assert.deepEqual(r.clients, []);
  assert.match(r.verdict.summary, /no income/);
});

test('high concentration → Partial with a concentration finding', async () => {
  const { L, agent } = SCENARIOS.concentration();
  const r = await audit(L, agent);
  assert.equal(r.verdict.code, 'partial');
  assert.equal(r.metrics.pct.third, 100);
  assert.ok(r.metrics.topClient.pct > 85);
  assert.ok(r.findings.some((f) => f.id === 'concentration'));
  assert.ok(r.verdict.score < 100);
});

test('same public key → linked; x402 payment via facilitator attributed to the client', async () => {
  const { L, agent, twin, client, facilitator } = SCENARIOS.sameKeyAndX402();
  const r = await audit(L, agent);
  assert.equal(r.clients.find((c) => c.account === twin).class, 'linked');
  const k = r.clients.find((c) => c.account === client);
  assert.ok(k, 'el cliente x402 es la contraparte, no el facilitador');
  assert.ok(!r.clients.some((c) => c.account === facilitator));
  const row = r.incomeTransactions.find((x) => x.counterparty === client);
  assert.match(row.signal, /x402 payment via facilitator/);
});

test('el informe es determinista y su hash se puede recalcular', async () => {
  const a = await audit(SCENARIOS.wash().L, '0.0.3001');
  const b = await audit(SCENARIOS.wash().L, '0.0.3001');
  assert.equal(a.integrity.hash, b.integrity.hash);
  assert.equal(reportHash(a), a.integrity.hash);
  const tampered = structuredClone(a);
  tampered.metrics.pct.third = 99;
  assert.notEqual(reportHash(tampered), a.integrity.hash);
});

test('nonexistent account → not_found error', async () => {
  const { L } = SCENARIOS.honest();
  await assert.rejects(audit(L, '0.0.424242'), (e) => e.code === 'not_found');
});

test('configurable thresholds change the verdict', async () => {
  const { L, agent } = SCENARIOS.ownerFunded();
  const strict = structuredClone(rules);
  strict.verdict.suspectMinLinkedPct = 30;
  const r = await runAudit({ ledger: L, account: agent, rules: strict, network: 'testnet', hashscanBase: 'https://hashscan.io/testnet', now: NOW_MS });
  assert.equal(r.verdict.code, 'suspect');
  assert.equal(r.thresholds.verdict.suspectMinLinkedPct, 30);
});
