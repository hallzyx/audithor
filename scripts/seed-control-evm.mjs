#!/usr/bin/env node
// Seed de cuentas de CONTROL en Hedera TESTNET usando solo el relay JSON-RPC (HTTPS, puerto 443).
// Alternativa a seed-control-accounts.mjs para entornos sin acceso gRPC a los nodos de consenso.
// En Hedera, enviar HBAR a una dirección EVM nueva crea la cuenta automáticamente (alias ECDSA).
// Requiere HEDERA_OPERATOR_ID/KEY con llave ECDSA y ~40 HBAR. Llaves de control -> DATA_DIR (ignorado por git).
//
//   --scenario honest | wash | both   (por defecto both)
//   honest: 4 clientes independientes pagan 2 veces cada uno al agente (ingresos de terceros).
//   wash:   dueño fondea agente y clientes; clientes pagan al agente; el agente devuelve y el cliente reenvía (circular).
// Uso: NODE_USE_ENV_PROXY=1 node --env-file-if-exists=.env scripts/seed-control-evm.mjs
import { createPublicClient, createWalletClient, http, parseEther, defineChain } from 'viem';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import { PrivateKey } from '@hiero-ledger/sdk';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadConfig } from '../server/config.js';
import { parsePrivateKey } from '../server/hcs/hedera.js';

const cfg = loadConfig();
if (cfg.network !== 'testnet') { console.error('Solo testnet.'); process.exit(2); }
if (!cfg.hedera.configured) { console.error('Faltan HEDERA_OPERATOR_ID y HEDERA_OPERATOR_KEY.'); process.exit(2); }
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const scenario = arg('scenario', 'both');
const RPC = process.env.HEDERA_JSON_RPC_URL || 'https://testnet.hashio.io/api';
const chain = defineChain({ id: 296, name: 'Hedera Testnet', nativeCurrency: { name: 'HBAR', symbol: 'HBAR', decimals: 18 }, rpcUrls: { default: { http: [RPC] } } });
const pub = createPublicClient({ chain, transport: http(RPC) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const opRaw = parsePrivateKey(PrivateKey, cfg.hedera.operatorKey, cfg.hedera.operatorKeyType).toStringRaw();
const operator = { label: 'operador', account: privateKeyToAccount(`0x${opRaw}`) };
const wallet = (acct) => createWalletClient({ account: acct, chain, transport: http(RPC) });

// Primera transferencia a una dirección nueva = creación automática de cuenta (~610k de gas); luego 21k.
const created = new Set();
async function send(from, to, hbar, label) {
  const gasPrice = await pub.getGasPrice();
  const gas = created.has(to.account.address) ? 21000n : 1_000_000n;
  const hash = await wallet(from.account).sendTransaction({ to: to.account.address, value: parseEther(String(hbar)), gas, gasPrice });
  const rcpt = await pub.waitForTransactionReceipt({ hash, timeout: 60_000 });
  if (rcpt.status !== 'success') throw new Error(`transferencia revertida: ${from.label} → ${to.label}`);
  created.add(to.account.address);
  console.log(`  → ${from.label} paga ${hbar} HBAR a ${to.label} (${label}) ${rcpt.status} ${hash.slice(0, 12)}…`);
  return hash;
}
const mk = (label) => { const pk = generatePrivateKey(); return { label, pk, account: privateKeyToAccount(pk) }; };
async function resolveId(w) {
  for (let i = 0; i < 20; i++) {
    const r = await fetch(`${cfg.mirrorUrl}/api/v1/accounts/${w.account.address}`);
    if (r.ok) { w.id = (await r.json()).account; return w.id; }
    await sleep(1500);
  }
  throw new Error(`No se resolvió el ID de ${w.label}`);
}

async function honest() {
  console.log('\nEscenario HONESTO (ingresos de terceros)…');
  const agent = mk('agente-honesto');
  const clients = [1, 2, 3, 4].map((i) => mk(`cliente-indep-${i}`));
  await send(operator, agent, 1, 'fondeo agente');
  for (const c of clients) await send(operator, c, 3, 'fondeo cliente');
  for (let round = 0; round < 2; round++) for (const c of clients) await send(c, agent, 0.5, 'pago por servicio');
  for (const w of [agent, ...clients]) await resolveId(w);
  return { agent, clients };
}
async function wash() {
  console.log('\nEscenario WASH TRADING / circular…');
  const owner = mk('dueño-wash'), agent = mk('agente-wash');
  const clients = [1, 2, 3].map((i) => mk(`cliente-vinculado-${i}`));
  await send(operator, owner, 30, 'fondeo dueño');
  await send(owner, agent, 2, 'fondeo agente');
  for (const c of clients) await send(owner, c, 3, 'fondeo cliente vinculado');
  for (let round = 0; round < 3; round++) for (const c of clients) await send(c, agent, 0.5, 'pago por servicio (control)');
  await send(agent, clients[0], 1, 'retiro (control)');
  await send(clients[0], agent, 0.9, 'pago por servicio (control)');
  for (const w of [owner, agent, ...clients]) await resolveId(w);
  return { owner, agent, clients };
}

const file = path.join(cfg.dataDir, 'control-accounts-evm.json');
const out = { note: 'Cuentas de CONTROL simuladas (testnet) vía JSON-RPC. No son clientes reales.', createdAt: new Date().toISOString(), network: 'testnet' };
const ser = (w) => ({ id: w.id, evm: w.account.address, privateKey: w.pk });
const save = async () => { await mkdir(cfg.dataDir, { recursive: true }); await writeFile(file, JSON.stringify(out, null, 2), { mode: 0o600 }); };
try {
  if (scenario === 'honest' || scenario === 'both') { const r = await honest(); out.honest = { agent: ser(r.agent), clients: r.clients.map(ser) }; await save(); }
  if (scenario === 'wash' || scenario === 'both') { const r = await wash(); out.wash = { owner: ser(r.owner), agent: ser(r.agent), clients: r.clients.map(ser) }; await save(); }
} catch (e) {
  console.error('ERROR:', e.shortMessage || e.message.split('\n')[0]);
  process.exit(1);
}
console.log('\nListo (llaves en el archivo local ignorado por git).');
if (out.honest) console.log(`Agente HONESTO: ${out.honest.agent.id} · https://hashscan.io/testnet/account/${out.honest.agent.id}`);
if (out.wash) console.log(`Agente WASH:    ${out.wash.agent.id} · https://hashscan.io/testnet/account/${out.wash.agent.id}`);
