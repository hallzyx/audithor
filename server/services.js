// Servicios de dominio compartidos por la API HTTP, el servidor MCP y los scripts.
import { MirrorClient } from './audit/mirror.js';
import { MirrorLedger } from './audit/ledger.js';
import { runAudit, AuditError } from './audit/engine.js';
import { Store } from './store.js';
import { HederaPublisher } from './hcs/hedera.js';
import { buildCertMessage } from './hcs/certificate.js';
import { HttpFacilitator } from './x402/facilitator.js';
import { EnsRegistrar } from './ens/ens.js';

export async function createServices(cfg, overrides = {}) {
  const mirror = overrides.mirror || new MirrorClient({ baseUrl: cfg.mirrorUrl });
  const store = overrides.store || (await new Store(cfg.dataDir).init());
  const publisher = overrides.publisher || new HederaPublisher(cfg);
  const facilitator = overrides.facilitator || new HttpFacilitator({ baseUrl: cfg.x402.facilitatorUrl });
  const ens = overrides.ens || new EnsRegistrar(cfg);
  const inflight = new Map();
  let running = 0;
  const MAX_CONCURRENT = 3;

  async function audit(account, { declaredOwners = [] } = {}) {
    const key = account + '|' + declaredOwners.slice().sort().join(',');
    if (inflight.has(key)) return inflight.get(key);
    if (running >= MAX_CONCURRENT) throw new AuditError('busy', 'Hay demasiadas auditorías en curso. Reintenta en unos segundos.');
    running++;
    const p = (async () => {
      const rules = cfg.rules;
      const budget = { used: 0, max: rules.limits.maxMirrorRequests };
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), rules.limits.auditTimeoutMs);
      try {
        const ledger = overrides.ledgerFactory ? overrides.ledgerFactory() : new MirrorLedger(mirror, { budget, signal: ctrl.signal });
        return await runAudit({ ledger, account, rules, network: cfg.network, hashscanBase: cfg.hashscanBase, declaredOwners, budget, now: overrides.now?.() });
      } catch (e) {
        if (ctrl.signal.aborted) throw new AuditError('timeout', 'La auditoría superó el tiempo máximo. Reintenta en unos segundos.');
        throw e;
      } finally {
        clearTimeout(timer);
      }
    })();
    inflight.set(key, p);
    try {
      return await p;
    } finally {
      inflight.delete(key);
      running--;
    }
  }

  const reportUrl = (hash) => `${cfg.publicUrl}/api/reports/${hash}`;

  async function ensureTopic() {
    if (cfg.hedera.topicId) return cfg.hedera.topicId;
    if (store.state.topicId) return store.state.topicId;
    const topicId = await publisher.createTopic();
    await store.setState({ topicId, topicCreatedAt: new Date().toISOString() });
    return topicId;
  }
  const topicId = () => cfg.hedera.topicId || store.state.topicId || null;

  /** Graba la piedra en HCS (o la deja pendiente con instrucciones). Nunca lanza. */
  async function certify(report) {
    const hash = report.integrity.hash;
    const message = buildCertMessage(report, reportUrl(hash));
    if (!publisher.configured) {
      const cert = {
        status: 'pending_config',
        message,
        instructions:
          'La piedra está firmada (hash SHA-256) pero no se grabó en HCS: configura HEDERA_OPERATOR_ID y HEDERA_OPERATOR_KEY (y opcionalmente HCS_TOPIC_ID) y usa «Grabar en HCS» o POST /api/reports/{hash}/publish.',
      };
      await store.updateEntry(hash, { cert: { status: cert.status } });
      return cert;
    }
    try {
      const t = await ensureTopic();
      const r = await publisher.publish(t, message);
      const cert = { status: 'published', topicId: t, sequence: r.sequence, transactionId: r.transactionId, topicUrl: `${cfg.hashscanBase}/topic/${t}`, message };
      await store.updateEntry(hash, { cert: { status: 'published', topicId: t, sequence: r.sequence, transactionId: r.transactionId } });
      if (ens.configured) {
        // P1: nombre rúnico ENS en segundo plano (no bloquea la respuesta)
        ens
          .register(report, cert)
          .then((e) => store.updateEntry(hash, { ens: { name: e.name, txs: e.txs } }))
          .catch((e) => store.updateEntry(hash, { ens: { error: safeError(e) } }));
      }
      return cert;
    } catch (e) {
      const cert = { status: 'failed', error: safeError(e), message };
      await store.updateEntry(hash, { cert: { status: 'failed', error: cert.error } });
      return cert;
    }
  }

  return { cfg, mirror, store, publisher, facilitator, ens, audit, certify, reportUrl, topicId };
}

/** Mensaje de error sin secretos ni trazas. */
export function safeError(e) {
  const m = String(e?.message || e || 'error').replace(/30[0-9a-f]{40,}/gi, '[redactado]').replace(/0x[0-9a-f]{64}/gi, '[redactado]');
  return m.slice(0, 200);
}
