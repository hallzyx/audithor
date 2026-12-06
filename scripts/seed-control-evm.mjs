#!/usr/bin/env node
// Seeds CONTROL accounts on Hedera TESTNET using only the JSON-RPC relay (HTTPS, port 443).
// Alternative to seed-control-accounts.mjs for environments without gRPC access to consensus nodes.
// On Hedera, sending HBAR to a new EVM address creates the account automatically (ECDSA alias).
// Requires HEDERA_OPERATOR_ID/KEY with an ECDSA key and ~40 HBAR. Control keys -> DATA_DIR (git-ignored).
//
//   --scenario honest | wash | both   (default: both)
//   honest: 4 independent clients each pay the agent twice (third-party income).
//   wash:   owner funds the agent and clients; clients pay the agent; the agent pays back and the client forwards it (circular).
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
if (!cfg.hedera.configured) { console.error('HEDERA_OPERATOR_ID and HEDERA_OPERATOR_KEY are missing.'); process.exit(2); }
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const scenario = arg('scenario', 'both');
const RPC = process.env.HEDERA_JSON_RPC_URL || 'https://testnet.hashio.io/api';
const chain = defineChain({ id: 296, name: 'Hedera Testnet', nativeCurrency: { name: 'HBAR', symbol: 'HBAR', decimals: 18 }, rpcUrls: { default: { http: [RPC] } } });
const pub = createPublicClient({ chain, transport: http(RPC) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const opRaw = parsePrivateKey(PrivateKey, cfg.hedera.operatorKey, cfg.hedera.operatorKeyType).toStringRaw();
const operator = { label: 'operator', account: privateKeyToAccount(`0x${opRaw}`) };
const wallet = (acct) => createWalletClient({ account: acct, chain, transport: http(RPC) });

// First transfer to a new address = automatic account creation (~610k gas); afterwards 21k.
const created = new Set();
async function send(from, to, hbar, label) {
  const gasPrice = await pub.getGasPrice();
  const gas = created.has(to.account.address) ? 21000n : 1_000_000n;
  const hash = await wallet(from.account).sendTransaction({ to: to.account.address, value: parseEther(String(hbar)), gas, gasPrice });
  const rcpt = await pub.waitForTransactionReceipt({ hash, timeout: 60_000 });
  if (rcpt.status !== 'success') throw new Error(`transfer reverted: ${from.label} → ${to.label}`);
  created.add(to.account.address);
  console.log(`  → ${from.label} pays ${hbar} HBAR to ${to.label} (${label}) ${rcpt.status} ${hash.slice(0, 12)}…`);
  return hash;
}
const mk = (label) => { const pk = generatePrivateKey(); return { label, pk, account: privateKeyToAccount(pk) }; };
async function resolveId(w) {
  for (let i = 0; i < 20; i++) {
    const r = await fetch(`${cfg.mirrorUrl}/api/v1/accounts/${w.account.address}`);
    if (r.ok) { w.id = (await r.json()).account; return w.id; }
    await sleep(1500);
  }
  throw new Error(`Could not resolve the ID of ${w.label}`);
}

async function honest() {
  console.log('\nEscenario HONESTO (ingresos de terceros)…');
  const agent = mk('honest-agent');
  const clients = [1, 2, 3, 4].map((i) => mk(`independent-client-${i}`));
  await send(operator, agent, 1, 'agent funding');
  for (const c of clients) await send(operator, c, 8, 'client funding');
  // Independent clients have their own activity (3 counterparties each besides the agent): they are real, established users.
  for (const c of clients) for (let k = 1; k <= 3; k++) await send(c, mk(`${c.label}-peer-${k}`), 0.1, 'client own activity');
  for (let round = 0; round < 2; round++) for (const c of clients) await send(c, agent, 0.5, 'service payment');
  for (const w of [agent, ...clients]) await resolveId(w);
  return { agent, clients };
}
async function wash() {
  console.log('\nEscenario WASH TRADING / circular…');
  const owner = mk('owner-wash'), agent = mk('agent-wash');
  const clients = [1, 2, 3].map((i) => mk(`linked-client-${i}`));
  await send(operator, owner, 30, 'owner funding');
  await send(owner, agent, 2, 'agent funding');
  for (const c of clients) await send(owner, c, 3, 'linked client funding');
  for (let round = 0; round < 3; round++) for (const c of clients) await send(c, agent, 0.5, 'service payment (control)');
  await send(agent, clients[0], 1, 'withdrawal (control)');
  await send(clients[0], agent, 0.9, 'service payment (control)');
  for (const w of [owner, agent, ...clients]) await resolveId(w);
  return { owner, agent, clients };
}

const file = path.join(cfg.dataDir, 'control-accounts-evm.json');
const out = { note: 'Simulated CONTROL accounts (testnet) via JSON-RPC. Not real clients.', createdAt: new Date().toISOString(), network: 'testnet' };
const ser = (w) => ({ id: w.id, evm: w.account.address, privateKey: w.pk });
const save = async () => { await mkdir(cfg.dataDir, { recursive: true }); await writeFile(file, JSON.stringify(out, null, 2), { mode: 0o600 }); };
try {
  if (scenario === 'honest' || scenario === 'both') { const r = await honest(); out.honest = { agent: ser(r.agent), clients: r.clients.map(ser) }; await save(); }
  if (scenario === 'wash' || scenario === 'both') { const r = await wash(); out.wash = { owner: ser(r.owner), agent: ser(r.agent), clients: r.clients.map(ser) }; await save(); }
} catch (e) {
  console.error('ERROR:', e.shortMessage || e.message.split('\n')[0]);
  process.exit(1);
}
console.log('\nDone (keys saved in the git-ignored local file).');
if (out.honest) console.log(`HONEST agent: ${out.honest.agent.id} · https://hashscan.io/testnet/account/${out.honest.agent.id}`);
if (out.wash) console.log(`WASH agent:     ${out.wash.agent.id} · https://hashscan.io/testnet/account/${out.wash.agent.id}`);
