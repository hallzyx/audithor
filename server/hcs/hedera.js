// Publicación en Hedera Consensus Service con el SDK de Hiero (@hiero-ledger/sdk).
// La llave del operador solo vive en variables de entorno del servidor.
import { encodeCertMessage } from './certificate.js';

let sdkPromise;
const sdk = () => (sdkPromise ||= import('@hiero-ledger/sdk'));

export function parsePrivateKey(PrivateKey, raw, type = 'auto') {
  const k = String(raw).trim();
  if (type === 'ed25519') return PrivateKey.fromStringED25519(k);
  if (type === 'ecdsa') return PrivateKey.fromStringECDSA(k.replace(/^0x/, ''));
  if (/^30[0-9a-f]+$/i.test(k) && k.length > 64) return PrivateKey.fromStringDer(k);
  // Las cuentas del portal de Hedera usan ECDSA por defecto; claves hex "0x…" son ECDSA.
  return PrivateKey.fromStringECDSA(k.replace(/^0x/, ''));
}

export class HederaPublisher {
  constructor(cfg) {
    this.cfg = cfg;
    this.client = null;
  }
  get configured() {
    return this.cfg.hedera.configured;
  }
  async #client() {
    if (this.client) return this.client;
    if (!this.configured) throw Object.assign(new Error('HCS sin configurar: faltan HEDERA_OPERATOR_ID y HEDERA_OPERATOR_KEY.'), { code: 'hcs_not_configured' });
    const { Client, PrivateKey, AccountId } = await sdk();
    const key = parsePrivateKey(PrivateKey, this.cfg.hedera.operatorKey, this.cfg.hedera.operatorKeyType);
    const client = this.cfg.network === 'mainnet' ? Client.forMainnet() : Client.forTestnet();
    client.setOperator(AccountId.fromString(this.cfg.hedera.operatorId), key);
    client.setDefaultMaxTransactionFee?.(new (await sdk()).Hbar(5));
    this.client = client;
    this.key = key;
    return client;
  }

  /** Crea un tema con submitKey = llave del operador (solo Audithor puede grabar piedras). */
  async createTopic(memo = 'Audithor · piedras rúnicas (audithor.cert/v1)') {
    const { TopicCreateTransaction } = await sdk();
    const client = await this.#client();
    const tx = await new TopicCreateTransaction().setTopicMemo(memo).setSubmitKey(this.key.publicKey).execute(client);
    const receipt = await tx.getReceipt(client);
    return receipt.topicId.toString();
  }

  /** Publica la piedra. Devuelve {topicId, sequence, transactionId}. */
  async publish(topicId, msg) {
    const { TopicMessageSubmitTransaction, TopicId } = await sdk();
    const client = await this.#client();
    const tx = await new TopicMessageSubmitTransaction().setTopicId(TopicId.fromString(topicId)).setMessage(encodeCertMessage(msg)).execute(client);
    const receipt = await tx.getReceipt(client);
    return { topicId, sequence: Number(receipt.topicSequenceNumber), transactionId: tx.transactionId.toString() };
  }

  async close() {
    try {
      this.client?.close();
    } catch {
      /* noop */
    }
  }
}

/** Lee mensajes de un tema desde Mirror Node (lo mismo que hace el verificador del navegador). */
export async function readTopicMessage(mirror, topicId, sequence) {
  const m = await mirror.get(`/api/v1/topics/${topicId}/messages/${sequence}`);
  if (!m) return null;
  return {
    topicId,
    sequence: m.sequence_number,
    consensusTimestamp: m.consensus_timestamp,
    payer: m.payer_account_id,
    text: Buffer.from(m.message, 'base64').toString('utf8'),
  };
}
export async function readTopicInfo(mirror, topicId) {
  return mirror.get(`/api/v1/topics/${topicId}`);
}
/** Busca en el tema la última piedra de una cuenta (recorre hasta `maxPages`). */
export async function findCertificates(mirror, topicId, { account, hash, maxPages = 5 } = {}) {
  const { items } = await mirror.paginate(`/api/v1/topics/${topicId}/messages?order=desc&limit=100`, 'messages', { maxPages });
  const out = [];
  for (const m of items) {
    let msg;
    try {
      msg = JSON.parse(Buffer.from(m.message, 'base64').toString('utf8'));
    } catch {
      continue;
    }
    if (account && msg.account !== account) continue;
    if (hash && msg.reportHash !== hash) continue;
    out.push({ sequence: m.sequence_number, consensusTimestamp: m.consensus_timestamp, payer: m.payer_account_id, msg });
  }
  return out;
}
