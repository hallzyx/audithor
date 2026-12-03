import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ensRecords, labelFor, accountFromLabel, ensNameFor, EnsRegistrar } from '../../server/ens/ens.js';
import { runAudit } from '../../server/audit/engine.js';
import { loadRules, loadConfig } from '../../server/config.js';
import { SCENARIOS, NOW_MS } from '../fixtures/synthetic-ledger.js';

test('nombre rúnico y registros ENSIP-26 + calificación', async () => {
  const r = await runAudit({ ledger: SCENARIOS.honest().L, account: '0.0.1001', rules: loadRules(), network: 'testnet', hashscanBase: 'x', now: NOW_MS });
  assert.equal(labelFor('0.0.1001'), '0-0-1001');
  assert.equal(accountFromLabel('0-0-1001'), '0.0.1001');
  assert.equal(accountFromLabel('evil'), null);
  assert.equal(ensNameFor('0.0.1001', 'audithor.eth'), '0-0-1001.audithor.eth');
  const rec = ensRecords(r, { publicUrl: 'https://a.example', cert: { topicId: '0.0.5', sequence: 7 } });
  assert.equal(rec['agent-endpoint[mcp]'], 'https://a.example/mcp');
  assert.equal(rec['audithor.verdict'], 'verified');
  assert.equal(rec['audithor.report-hash'], r.integrity.hash);
  assert.equal(JSON.parse(rec['agent-context']).account, '0.0.1001');
  assert.equal(new EnsRegistrar(loadConfig({})).configured, false);
});
