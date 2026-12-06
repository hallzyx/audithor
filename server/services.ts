// Domain services shared by the HTTP API, the MCP server and the scripts.
import { MirrorClient } from './audit/mirror.js';
import { MirrorLedger } from './audit/ledger.js';
import { runAudit, AuditError } from './audit/engine.js';
import { Store } from './store.js';
import { HederaPublisher } from './hcs/hedera.js';
import { buildCertMessage } from './hcs/certificate.js';
import { HttpFacilitator } from './x402/facilitator.js';
import { EnsRegistrar } from './ens/ens.js';
import type { Report } from './types.js';

/** Domain service container. */
export type Services = Awaited<ReturnType<typeof createServices>>;

export async function createServices(cfg: any, overrides: Record<string, any> = {}) {
  const mirror = overrides.mirror || new MirrorClient({ baseUrl: cfg.mirrorUrl });
  const store = overrides.store || (await new Store(cfg.dataDir).init());
  const publisher = overrides.publisher || new HederaPublisher(cfg);
  const facilitator = overrides.facilitator || new HttpFacilitator({ baseUrl: cfg.x402.facilitatorUrl });
  const ens = overrides.ens || new EnsRegistrar(cfg);
  const inflight = new Map<string, Promise<any>>();
  let running = 0;
  const MAX_CONCURRENT = 3;

  async function audit(account: string, { declaredOwners = [] }: { declaredOwners?: string[] } = {}) {
    const key = account + '|' + declaredOwners.slice().sort().join(',');
    if (inflight.has(key)) return inflight.get(key);
    if (running >= MAX_CONCURRENT) throw new AuditError('busy', 'Too many audits in progress. Try again in a few seconds.');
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
        if (ctrl.signal.aborted) throw new AuditError('timeout', 'The audit exceeded the maximum time. Try again in a few seconds.');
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

  const reportUrl = (hash: string) => `${cfg.publicUrl}/api/reports/${hash}`;

  async function ensureTopic() {
    if (cfg.hedera.topicId) return cfg.hedera.topicId;
    if (store.state.topicId) return store.state.topicId;
    const topicId = await publisher.createTopic();
    await store.setState({ topicId, topicCreatedAt: new Date().toISOString() });
    return topicId;
  }
  const topicId = () => cfg.hedera.topicId || store.state.topicId || null;

  /** Engraves the stone on HCS (or leaves it pending with instructions). Never throws. */
  async function certify(report: Report): Promise<any> {
    const hash = report.integrity.hash;
    const message = buildCertMessage(report, reportUrl(hash));
    if (!publisher.configured) {
      const cert = {
        status: 'pending_config',
        message,
        instructions:
          'The stone is signed (SHA-256 hash) but was not engraved on HCS: set HEDERA_OPERATOR_ID and HEDERA_OPERATOR_KEY (and optionally HCS_TOPIC_ID) and use "Engrave on HCS" or POST /api/reports/{hash}/publish.',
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
        // P1: ENS rune name in the background (does not block the response)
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

/** Error message without secrets or stack traces. */
export function safeError(e: any) {
  const m = String(e?.message || e || 'error').replace(/30[0-9a-f]{40,}/gi, '[redactado]').replace(/0x[0-9a-f]{64}/gi, '[redactado]');
  return m.slice(0, 200);
}
