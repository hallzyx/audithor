#!/usr/bin/env node
// P1 · Registers (or updates) the ENSv2 rune name on Sepolia for a stored report.
// Usage: node scripts/ens-register.mjs <reportHash> [--dry-run]
// Requires ENS_ENABLED=true, SEPOLIA_RPC_URL, ENS_PRIVATE_KEY (wallet that owns ENS_PARENT_NAME, with Sepolia ETH).
import { loadConfig } from '../server/config.js';
import { Store } from '../server/store.js';
import { EnsRegistrar, ensRecords, ensNameFor } from '../server/ens/ens.js';

const cfg = loadConfig();
const hash = process.argv[2];
const store = await new Store(cfg.dataDir).init();
const report = await store.getReport(hash || '');
if (!report) {
  console.error('Usage: node scripts/ens-register.mjs <hash> [--dry-run]  (the report must exist in DATA_DIR)');
  process.exit(2);
}
const entry = store.getEntry(hash);
const cert = entry?.cert?.status === 'published' ? entry.cert : null;
const parent = cfg.ens.parentName || 'audithor.eth';
console.log(`Name: ${ensNameFor(report.subject.account, parent)}`);
console.log('Records:', ensRecords(report, { publicUrl: cfg.publicUrl, cert }));
if (process.argv.includes('--dry-run')) process.exit(0);
const reg = new EnsRegistrar(cfg);
if (!reg.configured) {
  console.error('ENS not configured: set ENS_ENABLED=true, SEPOLIA_RPC_URL, ENS_PRIVATE_KEY and ENS_PARENT_NAME.');
  process.exit(2);
}
const r = await reg.register(report, cert);
await store.updateEntry(hash, { ens: { name: r.name, txs: r.txs } });
console.log('Done:', r);
