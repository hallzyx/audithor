#!/usr/bin/env node
// Verificación independiente de una piedra rúnica: lee el mensaje de HCS en Mirror Node (sin pasar por
// el servidor de Audithor), obtiene el informe (archivo local o URL) y recalcula su SHA-256 canónico.
//
// Uso: node scripts/verify-certificate.mjs --topic 0.0.X --seq N [--report informe.json | --report-url URL] [--network testnet]
//      node scripts/verify-certificate.mjs --topic 0.0.X --account 0.0.Y     (última piedra de una cuenta)
import { readFile } from 'node:fs/promises';
import { reportHash } from '../server/lib/canonical.js';
import { parseCertMessage, verifyReportAgainstMessage } from '../server/hcs/certificate.js';

const arg = (k) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const network = arg('network') || 'testnet';
const mirror = `https://${network}.mirrornode.hedera.com`;
const topic = arg('topic');
let seq = arg('seq');
if (!/^0\.0\.\d+$/.test(topic || '')) {
  console.error('Uso: --topic 0.0.X (--seq N | --account 0.0.Y) [--report archivo.json | --report-url URL]');
  process.exit(2);
}
const get = async (p) => {
  const r = await fetch(mirror + p, { signal: AbortSignal.timeout(15000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Mirror Node ${r.status}`);
  return r.json();
};

if (!seq && arg('account')) {
  const acc = arg('account');
  let next = `/api/v1/topics/${topic}/messages?order=desc&limit=100`;
  for (let i = 0; i < 10 && next && !seq; i++) {
    const page = await get(next);
    for (const m of page?.messages || []) {
      try {
        if (JSON.parse(Buffer.from(m.message, 'base64').toString()).account === acc) {
          seq = String(m.sequence_number);
          break;
        }
      } catch {}
    }
    next = page?.links?.next;
  }
  if (!seq) {
    console.error(`No hay piedras de ${acc} en el tema ${topic}.`);
    process.exit(1);
  }
}
const m = await get(`/api/v1/topics/${topic}/messages/${seq}`);
if (!m) {
  console.error(`✗ No existe el mensaje #${seq} en el tema ${topic} (${network}).`);
  process.exit(1);
}
const text = Buffer.from(m.message, 'base64').toString('utf8');
console.log(`✓ Mensaje #${seq} leído de ${mirror} · consenso ${m.consensus_timestamp} · pagado por ${m.payer_account_id}`);
const parsed = parseCertMessage(text);
if (!parsed.ok) {
  console.error('✗', parsed.error);
  process.exit(1);
}
const msg = parsed.msg;
console.log(`✓ Piedra ${msg.schema}: cuenta ${msg.account} · dictamen ${msg.verdict} · terceros ${msg.thirdPct} % · hash ${msg.reportHash}`);
const info = await get(`/api/v1/topics/${topic}`);
console.log(info?.submit_key?.key ? `✓ El tema exige llave de envío (${info.submit_key.key.slice(0, 16)}…)` : '! El tema no tiene llave de envío: cualquiera puede escribir en él');

let report;
if (arg('report')) report = JSON.parse(await readFile(arg('report'), 'utf8'));
else {
  const url = arg('report-url') || msg.reportUrl;
  console.log(`· Descargando informe de ${url}`);
  report = await (await fetch(url, { signal: AbortSignal.timeout(15000) })).json();
}
const res = verifyReportAgainstMessage(report, msg);
for (const c of res.checks) console.log(`${c.ok ? '✓' : '✗'} ${c.name}: ${c.detail}`);
console.log(res.ok ? `\nPIEDRA VERIFICADA · SHA-256 ${reportHash(report)}` : '\nLA VERIFICACIÓN FALLÓ');
process.exit(res.ok ? 0 : 1);
