#!/usr/bin/env node
// End-to-end smoke test against a running server and REAL Hedera testnet.
// Uso: node scripts/smoke-e2e.mjs [--api http://localhost:3000] [0.0.cuenta ...]
// No accounts needed: uses the control agent in data/control-accounts.json (if present) and a public testnet account.
import { readFile } from 'node:fs/promises';
import { reportHash } from '../server/lib/canonical.js';
import { parseCertMessage, verifyReportAgainstMessage } from '../server/hcs/certificate.js';

const args = process.argv.slice(2);
const api = (args.includes('--api') ? args[args.indexOf('--api') + 1] : 'http://localhost:3000').replace(/\/+$/, '');
let accounts = args.filter((a) => /^0\.0\.\d+$/.test(a));
if (!accounts.length) {
  accounts = ['0.0.11553311'];
  try {
    const c = JSON.parse(await readFile(new URL('../data/control-accounts.json', import.meta.url), 'utf8'));
    accounts.push(c.agent.id);
  } catch {}
}
let fails = 0;
const ok = (cond, msg) => (console.log(`${cond ? '✓' : '✗'} ${msg}`), cond || fails++);

const h = await fetch(`${api}/api/health`).then((r) => r.json());
ok(h.ok, `API alive (${h.network}, HCS ${h.hcs}, x402 ${h.x402 ? 'enabled' : 'disabled'})`);
for (const account of accounts) {
  const t0 = Date.now();
  const res = await fetch(`${api}/api/audits`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account, consent: true }) });
  if (res.status === 402) {
    ok(true, `${account}: 402 Payment Required (x402 enabled; use scripts/pay-and-audit.mjs)`);
    continue;
  }
  const j = await res.json();
  if (!ok(res.status === 201, `${account}: audit ${res.status} in ${Date.now() - t0} ms`)) {
    console.log('  ', j.error);
    continue;
  }
  const r = j.report;
  console.log(`   verdict ${r.verdict.label} · third parties ${r.metrics.pct.third} % · linked ${r.metrics.pct.linked} % · ${r.metrics.incomeTxCount} income txs · ${r.clients.length} counterparties`);
  ok(reportHash(r) === j.hash, `${account}: recomputed canonical hash matches (${j.hash.slice(0, 12)}…)`);
  const ev = r.findings.flatMap((f) => f.evidence);
  ok(ev.every((e) => /^https:\/\/hashscan\.io\/(testnet|mainnet)\/transaction\/\d+\.\d+$/.test(e.url)), `${account}: ${ev.length} evidencias con URL de HashScan`);
  const cert = j.certificate;
  if (cert.status === 'published') {
    await new Promise((r) => setTimeout(r, 6000));
    const m = await fetch(`https://${r.network}.mirrornode.hedera.com/api/v1/topics/${cert.topicId}/messages/${cert.sequence}`).then((x) => x.json());
    const p = parseCertMessage(Buffer.from(m.message, 'base64').toString('utf8'));
    ok(p.ok && verifyReportAgainstMessage(r, p.msg).ok, `${account}: stone read from Mirror Node (topic ${cert.topicId} #${cert.sequence}) and verified`);
  } else console.log(`   piedra: ${cert.status}${cert.instructions ? ' — ' + cert.instructions : ''}`);
}
console.log(fails ? `\n${fails} check(s) failed` : '\nSmoke OK');
process.exit(fails ? 1 : 0);
