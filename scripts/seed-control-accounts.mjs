#!/usr/bin/env node
// Crea en Hedera TESTNET el "agente de control" del demo: un ejemplo negativo SIMULADO a propósito
// (wash trading + flujo circular) para comparar con una cuenta honesta real. Se declara como tal.
//
//   dueño (fondeado por tu operador) ──crea──▶ agente de control
//   dueño ──fondea──▶ cliente1..3 ──pagan──▶ agente           (ingresos vinculados)
//   agente ──paga──▶ cliente1 ──devuelve──▶ agente            (flujo circular, 2 saltos)
//
// Requiere HEDERA_OPERATOR_ID / HEDERA_OPERATOR_KEY con ~40 HBAR de testnet (faucet: https://portal.hedera.com).
// Las llaves de las cuentas creadas (solo testnet) se guardan en data/control-accounts.json (ignorado por git).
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
  console.error('Faltan HEDERA_OPERATOR_ID y HEDERA_OPERATOR_KEY.');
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
  console.log(`  + ${label}: ${r.accountId} (fondeada con ${hbar} HBAR por ${payerId})`);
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
const owner = await create(operator.id, opKey, 12 + N_CLIENTS * 3, 'dueño');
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
console.log(`\nListo. Agente de control: ${agent.id} · https://hashscan.io/testnet/account/${agent.id}`);
console.log(`Espera ~10 s a que Mirror Node indexe y audítalo en la UI o con:\n  curl -XPOST localhost:${cfg.port}/api/audits -H 'content-type: application/json' -d '{"account":"${agent.id}","consent":true}'`);
console.log(`Llaves (solo testnet) guardadas en ${file}`);
client.close();
process.exit(0);
