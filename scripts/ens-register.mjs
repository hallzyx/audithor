#!/usr/bin/env node
// P1 · Registra (o actualiza) el nombre rúnico ENS en Sepolia para un informe guardado.
// Uso: node scripts/ens-register.mjs <hashDelInforme> [--dry-run]
// Requiere ENS_ENABLED=true, SEPOLIA_RPC_URL, ENS_PRIVATE_KEY (wallet dueña de ENS_PARENT_NAME, con ETH de Sepolia).
import { loadConfig } from '../server/config.js';
import { Store } from '../server/store.js';
import { EnsRegistrar, ensRecords, ensNameFor } from '../server/ens/ens.js';

const cfg = loadConfig();
const hash = process.argv[2];
const store = await new Store(cfg.dataDir).init();
const report = await store.getReport(hash || '');
if (!report) {
  console.error('Uso: node scripts/ens-register.mjs <hash> [--dry-run]  (el informe debe existir en DATA_DIR)');
  process.exit(2);
}
const entry = store.getEntry(hash);
const cert = entry?.cert?.status === 'published' ? entry.cert : null;
const parent = cfg.ens.parentName || 'audithor.eth';
console.log(`Nombre: ${ensNameFor(report.subject.account, parent)}`);
console.log('Registros:', ensRecords(report, { publicUrl: cfg.publicUrl, cert }));
if (process.argv.includes('--dry-run')) process.exit(0);
const reg = new EnsRegistrar(cfg);
if (!reg.configured) {
  console.error('ENS sin configurar: define ENS_ENABLED=true, SEPOLIA_RPC_URL, ENS_PRIVATE_KEY y ENS_PARENT_NAME.');
  process.exit(2);
}
const r = await reg.register(report, cert);
await store.updateEntry(hash, { ens: { name: r.name, txs: r.txs } });
console.log('Listo:', r);
