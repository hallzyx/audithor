#!/usr/bin/env node
// Cliente x402 de ejemplo (agente comprador): pide una auditoría, recibe 402, firma el pago
// (TransferTransaction parcialmente firmada con el feePayer del facilitador como pagador de la tx)
// y reintenta con PAYMENT-SIGNATURE. Mismo formato que @x402/hedera (cliente oficial).
//
// Uso: PAYER_ACCOUNT_ID=0.0.x PAYER_PRIVATE_KEY=302e… node scripts/pay-and-audit.mjs 0.0.AGENTE [--api http://localhost:3000] [--dry-run]
//   --dry-run: construye y muestra el pago sin enviarlo.
import { Client, PrivateKey, AccountId, TransferTransaction, TransactionId, Hbar, TokenId } from '@hiero-ledger/sdk';
import { parsePrivateKey } from '../server/hcs/hedera.js';

const args = process.argv.slice(2);
const account = args.find((a) => /^0\.0\.\d+$/.test(a));
const api = (args[args.indexOf('--api') + 1] && args.includes('--api') ? args[args.indexOf('--api') + 1] : process.env.AUDITHOR_API || 'http://localhost:3000').replace(/\/+$/, '');
const dry = args.includes('--dry-run');
if (!account) {
  console.error('Uso: node scripts/pay-and-audit.mjs 0.0.AGENTE [--api URL] [--dry-run]');
  process.exit(2);
}
const payerId = process.env.PAYER_ACCOUNT_ID;
const payerKeyRaw = process.env.PAYER_PRIVATE_KEY;
const body = JSON.stringify({ account, consent: true, listed: args.includes('--listed') });

const first = await fetch(`${api}/api/audits`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
if (first.status !== 402) {
  const j = await first.json().catch(() => ({}));
  console.log(`Respuesta ${first.status} (sin pago):`, j.hash ? `informe ${j.hash} · dictamen ${j.report?.verdict?.code} · pago ${j.payment?.status}` : j);
  process.exit(first.ok ? 0 : 1);
}
const pr = JSON.parse(Buffer.from(first.headers.get('payment-required'), 'base64').toString('utf8'));
const req = pr.accepts.find((a) => a.scheme === 'exact' && a.network.startsWith('hedera:'));
console.log('402 Payment Required →', JSON.stringify(req));
if (!payerId || !payerKeyRaw) {
  console.error('Define PAYER_ACCOUNT_ID y PAYER_PRIVATE_KEY (cuenta de testnet con HBAR) para pagar.');
  process.exit(2);
}
const payerKey = parsePrivateKey(PrivateKey, payerKeyRaw, (process.env.PAYER_KEY_TYPE || 'auto').toLowerCase());
const payer = AccountId.fromString(payerId);
const amount = BigInt(req.amount);
const tx = new TransferTransaction();
if (req.asset === '0.0.0') {
  tx.addHbarTransfer(payer, Hbar.fromTinybars((-amount).toString()));
  tx.addHbarTransfer(AccountId.fromString(req.payTo), Hbar.fromTinybars(amount.toString()));
} else {
  tx.addTokenTransfer(TokenId.fromString(req.asset), payer, -amount);
  tx.addTokenTransfer(TokenId.fromString(req.asset), AccountId.fromString(req.payTo), amount);
}
tx.setTransactionId(TransactionId.generate(AccountId.fromString(req.extra.feePayer)));
const client = req.network === 'hedera:mainnet' ? Client.forMainnet() : Client.forTestnet();
tx.freezeWith(client);
const signed = await tx.sign(payerKey);
client.close();
const payload = { x402Version: 2, resource: pr.resource, accepted: req, payload: { transaction: Buffer.from(signed.toBytes()).toString('base64') } };
if (dry) {
  console.log('PAYMENT-SIGNATURE (dry-run):', Buffer.from(JSON.stringify(payload)).toString('base64').slice(0, 120) + '…');
  process.exit(0);
}
const paid = await fetch(`${api}/api/audits`, { method: 'POST', headers: { 'content-type': 'application/json', 'PAYMENT-SIGNATURE': Buffer.from(JSON.stringify(payload)).toString('base64') }, body });
const j = await paid.json().catch(() => ({}));
const pres = paid.headers.get('payment-response');
console.log(`Respuesta ${paid.status}`);
if (pres) console.log('PAYMENT-RESPONSE:', Buffer.from(pres, 'base64').toString('utf8'));
console.log(j.hash ? `Informe ${j.hash} · dictamen ${j.report.verdict.code} · pago ${j.payment.status} ${j.payment.hashscanUrl || ''}` : JSON.stringify(j));
process.exit(paid.ok ? 0 : 1);
