// Pruebas del motor con transacciones SINTÉTICAS (test/fixtures/synthetic-ledger.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runAudit } from '../../server/audit/engine.js';
import { loadRules } from '../../server/config.js';
import { reportHash } from '../../server/lib/canonical.js';
import { SCENARIOS, NOW_MS } from '../fixtures/synthetic-ledger.js';

const rules = loadRules();
const audit = (L, account, extra = {}) =>
  runAudit({ ledger: L, account, rules, network: 'testnet', hashscanBase: 'https://hashscan.io/testnet', now: NOW_MS, ...extra });

test('caso honesto → Verificado, 100 % terceros, recurrentes y costos', async () => {
  const { L, agent } = SCENARIOS.honest();
  const r = await audit(L, agent);
  assert.equal(r.verdict.code, 'verified', r.verdict.reasons.join(' | '));
  assert.equal(r.metrics.pct.third, 100);
  assert.equal(r.metrics.uniqueClients, 5);
  assert.equal(r.metrics.recurringClients, 5);
  assert.equal(r.metrics.costs, 5);
  assert.ok(r.metrics.networkFees > 0, 'el agente pagó comisiones');
  assert.equal(r.findings.filter((f) => f.kind === 'circular' || f.kind === 'linked').length, 0);
  assert.ok(r.verdict.score >= 80);
  assert.match(r.verdict.summary, /^Dictamen: Verificado/);
  // comisiones de red y nodos no aparecen como clientes
  assert.ok(r.clients.every((c) => !['0.0.3', '0.0.98'].includes(c.account)));
});

test('wash trading simple → Sospechoso con evidencias enlazadas', async () => {
  const { L, agent, owner } = SCENARIOS.wash();
  const r = await audit(L, agent);
  assert.equal(r.verdict.code, 'suspect');
  assert.equal(r.metrics.pct.third, 0);
  assert.equal(r.metrics.pct.linked, 100);
  assert.ok(r.owners.detected.some((o) => o.account === owner && o.reason === 'creator'));
  const f = r.findings.find((x) => x.id === 'owner_linked');
  assert.ok(f, 'hay hallazgo de vinculados');
  assert.ok(f.evidence.length > 0);
  for (const e of f.evidence) assert.match(e.url, /^https:\/\/hashscan\.io\/testnet\/transaction\/\d+\.\d+$/);
  assert.ok(r.clients.every((c) => c.signals[0].startsWith('Fondeada por el dueño')));
  assert.equal(r.metrics.ownerContributions, 10);
  assert.ok(r.findings.some((f) => f.id === 'owner_capital'));
});

test('flujo circular de 2 y 3 saltos → Sospechoso (circular)', async () => {
  const { L, agent, c1, c2 } = SCENARIOS.circular();
  const r = await audit(L, agent);
  assert.equal(r.verdict.code, 'suspect');
  const k1 = r.clients.find((c) => c.account === c1);
  const k2 = r.clients.find((c) => c.account === c2);
  assert.equal(k1.class, 'circular');
  assert.deepEqual(k1.path, [agent, c1, agent]);
  assert.equal(k2.class, 'circular');
  assert.equal(k2.path.length, 4); // agente -> M -> C2 -> agente
  assert.match(k2.signals[0], /Retorna al origen en 3 saltos/);
  assert.ok(r.metrics.pct.circular > 90);
  assert.match(r.verdict.summary, /flujo circular/);
  const fc = r.findings.find((f) => f.id === 'circular_flows');
  assert.ok(fc.evidence.length >= 3);
});

test('cliente fondeado por el dueño (~40 %) → Parcial', async () => {
  const { L, agent, linkedClient } = SCENARIOS.ownerFunded();
  const r = await audit(L, agent);
  assert.equal(r.verdict.code, 'partial', r.verdict.reasons.join(' | '));
  assert.equal(r.clients.find((c) => c.account === linkedClient).class, 'linked');
  assert.ok(r.metrics.pct.third >= 55 && r.metrics.pct.third <= 65, String(r.metrics.pct.third));
});

test('cuentas sin historial propio → evidencia insuficiente → Parcial', async () => {
  const { L, agent } = SCENARIOS.noHistory();
  const r = await audit(L, agent);
  assert.equal(r.clients.filter((c) => c.class === 'unverified').length, 3);
  assert.equal(r.verdict.code, 'partial');
  assert.equal(r.metrics.pct.insufficient, 75);
  assert.ok(r.findings.some((f) => f.id === 'no_history'));
});

test('cuenta sin ingresos → Sin dictamen, informe vacío bien formado', async () => {
  const { L, agent } = SCENARIOS.noIncome();
  const r = await audit(L, agent);
  assert.equal(r.verdict.code, 'none');
  assert.equal(r.verdict.score, null);
  assert.equal(r.metrics.incomeTxCount, 0);
  assert.equal(r.metrics.income, 0);
  assert.equal(r.metrics.costs, 1);
  assert.deepEqual(r.clients, []);
  assert.match(r.verdict.summary, /no tiene ingresos/);
});

test('concentración alta → Parcial con hallazgo de concentración', async () => {
  const { L, agent } = SCENARIOS.concentration();
  const r = await audit(L, agent);
  assert.equal(r.verdict.code, 'partial');
  assert.equal(r.metrics.pct.third, 100);
  assert.ok(r.metrics.topClient.pct > 85);
  assert.ok(r.findings.some((f) => f.id === 'concentration'));
  assert.ok(r.verdict.score < 100);
});

test('misma llave pública → vinculado; pago x402 vía facilitador atribuido al cliente', async () => {
  const { L, agent, twin, client, facilitator } = SCENARIOS.sameKeyAndX402();
  const r = await audit(L, agent);
  assert.equal(r.clients.find((c) => c.account === twin).class, 'linked');
  const k = r.clients.find((c) => c.account === client);
  assert.ok(k, 'el cliente x402 es la contraparte, no el facilitador');
  assert.ok(!r.clients.some((c) => c.account === facilitator));
  const row = r.incomeTransactions.find((x) => x.counterparty === client);
  assert.match(row.signal, /Pago x402 vía facilitador/);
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

test('cuenta inexistente → error not_found', async () => {
  const { L } = SCENARIOS.honest();
  await assert.rejects(audit(L, '0.0.424242'), (e) => e.code === 'not_found');
});

test('umbrales configurables cambian el dictamen', async () => {
  const { L, agent } = SCENARIOS.ownerFunded();
  const strict = structuredClone(rules);
  strict.verdict.suspectMinLinkedPct = 30;
  const r = await runAudit({ ledger: L, account: agent, rules: strict, network: 'testnet', hashscanBase: 'https://hashscan.io/testnet', now: NOW_MS });
  assert.equal(r.verdict.code, 'suspect');
  assert.equal(r.thresholds.verdict.suspectMinLinkedPct, 30);
});
