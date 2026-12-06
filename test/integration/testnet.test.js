// Integration tests against REAL Hedera TESTNET (Mirror Node and the Blocky402 facilitator).
// If the network does not respond, they are skipped with a message instead of failing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MirrorClient } from '../../server/audit/mirror.js';
import { MirrorLedger } from '../../server/audit/ledger.js';
import { runAudit } from '../../server/audit/engine.js';
import { loadRules } from '../../server/config.js';
import { reportHash } from '../../server/lib/canonical.js';
import { HttpFacilitator } from '../../server/x402/facilitator.js';

const MIRROR = 'https://testnet.mirrornode.hedera.com';
async function reachable(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    return r.ok;
  } catch {
    return false;
  }
}
const mirrorUp = await reachable(`${MIRROR}/api/v1/network/nodes?limit=1`);
const facUp = await reachable('https://api.testnet.blocky402.com/supported');

// Public testnet account observed on 2026-12-03 with x402 payments via Blocky402 that loop back to the origin.
const REAL = process.env.AUDITHOR_IT_ACCOUNT || '0.0.11553311';

test(`real audit of ${REAL} on testnet`, { skip: !mirrorUp && 'testnet Mirror Node is not responding: skipped', timeout: 60000 }, async () => {
  const rules = loadRules();
  const budget = { used: 0, max: rules.limits.maxMirrorRequests };
  const ledger = new MirrorLedger(new MirrorClient({ baseUrl: MIRROR }), { budget });
  const r = await runAudit({ ledger, account: REAL, rules, network: 'testnet', hashscanBase: 'https://hashscan.io/testnet', budget });
  assert.ok(['verified', 'partial', 'suspect', 'none'].includes(r.verdict.code));
  assert.equal(reportHash(r), r.integrity.hash);
  assert.ok(budget.used > 0 && budget.used <= budget.max);
  for (const f of r.findings) for (const e of f.evidence) assert.match(e.url, /^https:\/\/hashscan\.io\/testnet\/transaction\//);
  console.log(`  ${REAL}: ${r.verdict.label} · third parties ${r.metrics.pct.third} % · ${r.metrics.incomeTxCount} income txs · ${budget.used} requests`);
});

test('nonexistent account on testnet → not_found', { skip: !mirrorUp && 'Mirror Node is not responding', timeout: 30000 }, async () => {
  const ledger = new MirrorLedger(new MirrorClient({ baseUrl: MIRROR }));
  await assert.rejects(runAudit({ ledger, account: '0.0.99999999', rules: loadRules(), network: 'testnet', hashscanBase: 'x' }), (e) => e.code === 'not_found');
});

test('Blocky402 anuncia hedera:testnet (x402 v2, exact) con feePayer', { skip: !facUp && 'Blocky402 no responde: se omite', timeout: 30000 }, async () => {
  const f = new HttpFacilitator({ baseUrl: 'https://api.testnet.blocky402.com' });
  const fp = await f.feePayerFor('hedera:testnet');
  assert.match(fp, /^0\.0\.\d+$/);
});
