#!/usr/bin/env node
// Crea el tema HCS de Audithor (submitKey = llave del operador). Requiere HEDERA_OPERATOR_ID/KEY.
// Copia el ID resultante en HCS_TOPIC_ID.
import { loadConfig } from '../server/config.js';
import { HederaPublisher } from '../server/hcs/hedera.js';

const cfg = loadConfig();
if (!cfg.hedera.configured) {
  console.error('Faltan HEDERA_OPERATOR_ID y HEDERA_OPERATOR_KEY (cuenta de testnet de https://portal.hedera.com).');
  process.exit(2);
}
const pub = new HederaPublisher(cfg);
const topicId = await pub.createTopic();
console.log(`Tema creado: ${topicId}\nhttps://hashscan.io/${cfg.network}/topic/${topicId}\n\nAñade a tu .env:\nHCS_TOPIC_ID=${topicId}`);
await pub.close();
process.exit(0);
