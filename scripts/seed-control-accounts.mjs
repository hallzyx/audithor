#!/usr/bin/env node
// Creates the demo "control agent" on Hedera TESTNET: a deliberately SIMULATED negative example
// (wash trading + circular flow) to compare with a real honest account. It is declared as such.
//
//   owner (funded by your operator) ──creates──▶ control agent
//   owner ──funds──▶ client1..3 ──pay──▶ agent           (linked income)
//   agente ──paga──▶ cliente1 ──devuelve──▶ agente            (flujo circular, 2 saltos)
//
// Requires HEDERA_OPERATOR_ID / HEDERA_OPERATOR_KEY with ~40 testnet HBAR (faucet: https://portal.hedera.com).
// The keys of the created accounts (testnet only) are saved in data/control-accounts.json (git-ignored).
// Uso: node scripts/seed-control-accounts.mjs [--clients 3] [--payments 3]
import { Client, PrivateKey, AccountId, AccountCreateTransaction, TransferTransaction, Hbar } from '@hiero-ledger/sdk';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadConfig } from '../server/config.js';
import { parsePrivateKey } from '../server/hcs/hedera.js';

const cfg = loadConfig();
if (cfg.network !== 'testnet') {
  console.error('Este script solo corre en testnet.');
  process.exit(2);
}
if (!cfg.hedera.configured) {
  console.error('HEDERA_OPERATOR_ID and HEDERA_OPERATOR_KEY are missing.');
  process.exit(2);
}
const opt = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? Number(process.argv[i + 1]) : d;
};
const N_CLIENTS = Math.min(6, opt('clients', 3));
const N_PAY = Math.min(6, opt('payments', 3));

const opKey = parsePrivateKey(PrivateKey, cfg.hedera.operatorKey, cfg.hedera.operatorKeyType);
const client = Client.forTestnet().setOperator(AccountId.fromString(cfg.hedera.operatorId), opKey);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function create(payerId, payerKey, hbar, label) {
  const key = PrivateKey.generateECDSA();
  const tx = new AccountCreateTransaction().setKeyWithoutAlias(key.publicKey).setInitialBalance(new Hbar(hbar)).setAccountMemo(`audithor control: ${label}`);
  const c = Client.forTestnet().setOperator(payerId, payerKey);
  const res = await tx.execute(c);
  const r = await res.getReceipt(c);
  c.close();
  console.log(`  + ${label}: ${r.accountId} (funded with ${hbar} HBAR by ${payerId})`);
  return { id: r.accountId.toString(), key };
}
async function pay(from, to, hbar, note) {
  const c = Client.forTestnet().setOperator(from.id, from.key);
  const res = await new TransferTransaction().addHbarTransfer(from.id, new Hbar(-hbar)).addHbarTransfer(to.id, new Hbar(hbar)).setTransactionMemo(note).execute(c);
  const rec = await res.getReceipt(c);
  c.close();
  console.log(`  → ${from.id} paga ${hbar} HBAR a ${to.id} (${note}) ${rec.status}`);
}

console.log('Creando agente de control (SIMULADO, solo testnet)…');
const operator = { id: cfg.hedera.operatorId, key: opKey };
const owner = await create(operator.id, opKey, 12 + N_CLIENTS * 3, 'owner');
const agent = await create(owner.id, owner.key, 2, 'agente de control');
const clients = [];
for (let i = 0; i < N_CLIENTS; i++) clients.push(await create(owner.id, owner.key, 3, `cliente vinculado ${i + 1}`));
await sleep(3000);
for (let p = 0; p < N_PAY; p++) for (const c of clients) await pay(c, agent, 0.5, 'pago por servicio (control)');
console.log('Flujo circular: el agente paga a un cliente y el cliente le devuelve el dinero…');
await pay(agent, clients[0], 1, 'retiro (control)');
await sleep(2000);
await pay(clients[0], agent, 0.9, 'pago por servicio (control)');

const out = {
  note: 'Cuentas de CONTROL simuladas para el demo de Audithor (testnet). No son clientes reales.',
  createdAt: new Date().toISOString(),
  network: 'testnet',
  owner: { id: owner.id, privateKey: owner.key.toStringDer() },
  agent: { id: agent.id, privateKey: agent.key.toStringDer() },
  clients: clients.map((c) => ({ id: c.id, privateKey: c.key.toStringDer() })),
};
const file = path.join(cfg.dataDir, 'control-accounts.json');
await mkdir(cfg.dataDir, { recursive: true });
await writeFile(file, JSON.stringify(out, null, 2), { mode: 0o600 });
console.log(`\nDone. Control agent: ${agent.id} · https://hashscan.io/testnet/account/${agent.id}`);
console.log(`Wait ~10 s for Mirror Node to index, then audit it in the UI or with:\n  curl -XPOST localhost:${cfg.port}/api/audits -H 'content-type: application/json' -d '{"account":"${agent.id}","consent":true}'`);
console.log(`Keys (testnet only) saved in ${file}`);
client.close();
process.exit(0);
