#!/usr/bin/env node
// Creates Audithor's HCS topic (submitKey = operator key). Requires HEDERA_OPERATOR_ID/KEY.
// Copy the resulting ID into HCS_TOPIC_ID.
import { loadConfig } from '../server/config.js';
import { HederaPublisher } from '../server/hcs/hedera.js';

const cfg = loadConfig();
if (!cfg.hedera.configured) {
  console.error('HEDERA_OPERATOR_ID and HEDERA_OPERATOR_KEY are missing (testnet account from https://portal.hedera.com).');
  process.exit(2);
}
const pub = new HederaPublisher(cfg);
const topicId = await pub.createTopic();
console.log(`Topic created: ${topicId}\nhttps://hashscan.io/${cfg.network}/topic/${topicId}\n\nAdd to your .env:\nHCS_TOPIC_ID=${topicId}`);
await pub.close();
process.exit(0);
