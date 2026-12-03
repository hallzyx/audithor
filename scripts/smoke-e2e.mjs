#!/usr/bin/env node
// Smoke test end-to-end contra un servidor en marcha y Hedera testnet REAL.
// Uso: node scripts/smoke-e2e.mjs [--api http://localhost:3000] [0.0.cuenta ...]
// Sin cuentas: usa el agente de control de data/control-accounts.json (si existe) y una cuenta pública de testnet.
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
ok(h.ok, `API viva (${h.network}, HCS ${h.hcs}, x402 ${h.x402 ? 'activo' : 'desactivado'})`);
for (const account of accounts) {
  const t0 = Date.now();
  const res = await fetch(`${api}/api/audits`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account, consent: true }) });
  if (res.status === 402) {
    ok(true, `${account}: 402 Payment Required (x402 activo; usa scripts/pay-and-audit.mjs)`);
    continue;
  }
  const j = await res.json();
  if (!ok(res.status === 201, `${account}: auditoría ${res.status} en ${Date.now() - t0} ms`)) {
    console.log('  ', j.error);
    continue;
  }
  const r = j.report;
  console.log(`   dictamen ${r.verdict.label} · terceros ${r.metrics.pct.third} % · vinculados ${r.metrics.pct.linked} % · ${r.metrics.incomeTxCount} ingresos · ${r.clients.length} contrapartes`);
  ok(reportHash(r) === j.hash, `${account}: hash canónico recalculado coincide (${j.hash.slice(0, 12)}…)`);
  const ev = r.findings.flatMap((f) => f.evidence);
  ok(ev.every((e) => /^https:\/\/hashscan\.io\/(testnet|mainnet)\/transaction\/\d+\.\d+$/.test(e.url)), `${account}: ${ev.length} evidencias con URL de HashScan`);
  const cert = j.certificate;
  if (cert.status === 'published') {
    await new Promise((r) => setTimeout(r, 6000));
    const m = await fetch(`https://${r.network}.mirrornode.hedera.com/api/v1/topics/${cert.topicId}/messages/${cert.sequence}`).then((x) => x.json());
    const p = parseCertMessage(Buffer.from(m.message, 'base64').toString('utf8'));
    ok(p.ok && verifyReportAgainstMessage(r, p.msg).ok, `${account}: piedra leída de Mirror Node (tema ${cert.topicId} #${cert.sequence}) y verificada`);
  } else console.log(`   piedra: ${cert.status}${cert.instructions ? ' — ' + cert.instructions : ''}`);
}
console.log(fails ? `\n${fails} comprobación(es) fallaron` : '\nSmoke OK');
process.exit(fails ? 1 : 0);
