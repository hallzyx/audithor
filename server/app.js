// API HTTP + estáticos. Seguridad: validación estricta, CORS cerrado por defecto, cabeceras seguras,
// límites de tamaño y de frecuencia, errores sin secretos, sin SSRF (solo Mirror Node y el facilitador configurados).
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import cors from '@fastify/cors';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { ROOT, publicConfig, formatPrice } from './config.js';
import { normalizeAccountId, isSha256Hex, normalizeEnsName } from './lib/ids.js';
import { accountFromLabel } from './ens/ens.js';
import { AuditError } from './audit/engine.js';
import { MirrorError } from './audit/mirror.js';
import { safeError } from './services.js';
import { H_REQUIRED, H_SIGNATURE, H_SIGNATURE_V1, H_RESPONSE, b64json, fromB64json, buildRequirements, buildPaymentRequired, matchesRequirements } from './x402/payment.js';
import { readTopicMessage, readTopicInfo } from './hcs/hedera.js';
import { parseCertMessage, verifyReportAgainstMessage } from './hcs/certificate.js';
import { shouldPay } from './should-pay.js';
import { verdictBadge } from '../brand/components/badge.js';
import { registerMcp } from './mcp/http.js';

const PUBLIC = path.join(ROOT, 'public');
const PAGES = { '/': 'index.html', '/verificar': 'verify.html', '/salon': 'hall.html', '/metodologia': 'methodology.html', '/verify': 'verify.html', '/hall': 'hall.html', '/methodology': 'methodology.html' };
const REPORT_VIEWS = new Set(['graph', 'evidence', 'method']);

export async function buildApp(svc, { logger = true } = {}) {
  const { cfg, store } = svc;
  const app = Fastify({
    logger: logger ? { level: cfg.env === 'production' ? 'info' : 'info', redact: ['req.headers.authorization', 'req.headers["payment-signature"]', 'req.headers["x-payment"]'] } : false,
    bodyLimit: 16 * 1024,
    trustProxy: cfg.trustProxy,
    requestTimeout: 90_000,
    ajv: { customOptions: { removeAdditional: false, coerceTypes: false, allErrors: false } },
  });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", cfg.mirrorUrl],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: cfg.env === 'production' ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    hsts: cfg.env === 'production',
  });
  if (cfg.corsOrigins.length) {
    await app.register(cors, {
      origin: cfg.corsOrigins,
      methods: ['GET', 'POST'],
      allowedHeaders: ['content-type', H_SIGNATURE, H_SIGNATURE_V1],
      exposedHeaders: [H_REQUIRED, H_RESPONSE],
      maxAge: 600,
    });
  }
  await app.register(rateLimit, { global: true, max: cfg.rateLimitPerMin * 4, timeWindow: '1 minute', allowList: (req) => !req.url.startsWith('/api/') && !req.url.startsWith('/mcp') });

  // Solo /css, /js e /img como estáticos; las páginas pasan por sendPage (includes) y las rutas declaradas.
  for (const sub of ['css', 'js', 'img', 'locales']) {
    await app.register(fastifyStatic, { root: path.join(PUBLIC, sub), prefix: `/${sub}/`, decorateReply: sub === 'css', index: false, maxAge: cfg.env === 'production' ? '1h' : 0 });
  }
  for (const sub of ['tokens', 'components', 'motion', 'bindrune', 'logo', 'runes']) {
    await app.register(fastifyStatic, { root: path.join(ROOT, 'brand', sub), prefix: `/brand/${sub}/`, decorateReply: false, index: false, maxAge: cfg.env === 'production' ? '1d' : 0 });
  }

  const partials = {};
  for (const name of ['head', 'header', 'footer', 'app-header', 'app-footer']) partials[name] = await readFile(path.join(PUBLIC, 'partials', `${name}.html`), 'utf8');
  const pageCache = new Map();
  const sendPage = async (reply, file, status = 200) => {
    let html = cfg.env === 'production' ? pageCache.get(file) : null;
    if (!html) {
      html = (await readFile(path.join(PUBLIC, file), 'utf8')).replace(/<!--#include (head|header|footer|app-header|app-footer)-->/g, (_, n) => partials[n]);
      pageCache.set(file, html);
    }
    return reply.code(status).type('text/html; charset=utf-8').header('cache-control', 'no-cache').send(html);
  };
  for (const [route, file] of Object.entries(PAGES)) app.get(route, (req, reply) => sendPage(reply, file));
  app.get('/informe/:hash', (req, reply) => (isSha256Hex(req.params.hash) ? sendPage(reply, 'report.html') : sendPage(reply, '404.html', 404)));
  app.get('/piedra/:hash', (req, reply) => (isSha256Hex(req.params.hash) ? sendPage(reply, 'report.html') : sendPage(reply, '404.html', 404)));
  // Rutas del informe en inglés con subvistas enlazables (deep-links): resumen, grafo, evidencias y método.
  app.get('/report/:hash', (req, reply) => (isSha256Hex(req.params.hash) ? sendPage(reply, 'report.html') : sendPage(reply, '404.html', 404)));
  app.get('/report/:hash/:view', (req, reply) => (isSha256Hex(req.params.hash) && REPORT_VIEWS.has(req.params.view) ? sendPage(reply, 'report.html') : sendPage(reply, '404.html', 404)));

  // ---------------------------------------------------------------- API
  app.get('/api/health', async () => ({ ok: true, network: cfg.network, engine: publicConfig(cfg).engineVersion, hcs: cfg.hedera.configured ? 'configured' : 'pending_config', x402: cfg.x402.enabled }));
  app.get('/api/config', async () => ({ ...publicConfig(cfg), hcs: { configured: cfg.hedera.configured, topicId: svc.topicId() } }));
  app.get('/api/methodology', async () => ({ thresholds: cfg.rules }));

  app.post(
    '/api/audits',
    {
      config: { rateLimit: { max: cfg.auditRateLimitPerMin, timeWindow: '1 minute' } },
      schema: {
        body: {
          type: 'object',
          required: ['account'],
          additionalProperties: false,
          properties: {
            account: { type: 'string', maxLength: 40 },
            owners: { type: 'array', maxItems: 5, items: { type: 'string', maxLength: 40 } },
            listed: { type: 'boolean' },
            consent: { type: 'boolean' },
            publish: { type: 'boolean' },
          },
        },
      },
    },
    async (req, reply) => {
      const account = normalizeAccountId(req.body.account) || accountFromEns(req.body.account);
      if (!account) return reply.code(400).send(err('bad_account', 'Eso no es una cuenta Hedera. Usa el formato 0.0.12345.'));
      const owners = [];
      for (const o of req.body.owners || []) {
        const n = normalizeAccountId(o);
        if (!n) return reply.code(400).send(err('bad_owner', `Cuenta del dueño inválida: ${String(o).slice(0, 40)}`));
        owners.push(n);
      }
      if (req.body.consent !== true) return reply.code(400).send(err('consent_required', 'Confirma que la cuenta es tuya o que tienes permiso para auditarla. La auditoría usa solo información pública en cadena.'));

      // ---- x402 (RF-08): primera auditoría por cuenta gratuita
      let payment = null;
      const free = !cfg.x402.enabled || (cfg.x402.freeFirstAudit && !store.hasAuditFor(account));
      let requirements = null;
      let paymentPayload = null;
      if (!free) {
        try {
          const feePayer = cfg.x402.feePayer || (await svc.facilitator.feePayerFor(`hedera:${cfg.network}`));
          if (!feePayer) throw new Error('El facilitador no anuncia hedera para esta red');
          requirements = buildRequirements(cfg.x402, { network: cfg.network, feePayer });
        } catch (e) {
          req.log.warn({ e: safeError(e) }, 'facilitador no disponible');
          return reply.code(503).send(err('facilitator_unavailable', 'El facilitador x402 no responde. No se cobró nada. Reintenta en unos segundos.'));
        }
        const header = req.headers[H_SIGNATURE.toLowerCase()] || req.headers[H_SIGNATURE_V1.toLowerCase()];
        const resourceUrl = `${cfg.publicUrl}/api/audits`;
        const description = `Auditoría Audithor de ${account} (${formatPrice(cfg.x402)})`;
        if (!header) {
          const pr = buildPaymentRequired({ requirements, resourceUrl, description, error: 'PAYMENT-SIGNATURE header is required' });
          return reply.code(402).header(H_REQUIRED, b64json(pr)).header('cache-control', 'no-store').send({ ...pr, message: `Pago requerido: ${formatPrice(cfg.x402)} por x402 (Hedera ${cfg.network}).` });
        }
        try {
          paymentPayload = fromB64json(String(header));
        } catch {
          return reply.code(400).send(err('bad_payment_header', 'Cabecera PAYMENT-SIGNATURE ilegible.'));
        }
        const mismatch = matchesRequirements(paymentPayload, requirements);
        if (mismatch) return paymentFailed(reply, requirements, resourceUrl, description, mismatch);
        let ver;
        try {
          ver = await svc.facilitator.verify(paymentPayload, requirements);
        } catch (e) {
          req.log.warn({ e: safeError(e) }, 'verify falló');
          return reply.code(503).send(err('facilitator_unavailable', 'El facilitador x402 no responde. No se cobró nada.'));
        }
        if (!ver.isValid) return paymentFailed(reply, requirements, resourceUrl, description, ver.invalidReason || 'invalid_payment');
        payment = { status: 'verified', payer: ver.payer || null };
      }

      // ---- auditoría
      let report;
      try {
        report = await svc.audit(account, { declaredOwners: owners });
      } catch (e) {
        return auditFailure(req, reply, e);
      }

      // ---- liquidación tras entregar valor (si falla no se entrega el informe y no se cobra)
      if (paymentPayload) {
        let st;
        try {
          st = await svc.facilitator.settle(paymentPayload, requirements);
        } catch (e) {
          req.log.warn({ e: safeError(e) }, 'settle falló');
          st = { success: false, errorReason: 'unexpected_settle_error' };
        }
        if (!st.success) {
          reply.header(H_RESPONSE, b64json({ success: false, errorReason: st.errorReason, network: requirements.network, transaction: '' }));
          return reply.code(402).send(err('payment_not_settled', `Pago x402 no confirmado (${st.errorReason || 'sin motivo'}). No se cobró nada. Vuelve a intentarlo.`));
        }
        const txId = st.transactionId || st.transaction || null;
        payment = { status: 'settled', payer: st.payer || payment?.payer || null, transactionId: txId, network: st.network || requirements.network, amount: requirements.amount, asset: requirements.asset, payTo: requirements.payTo, hashscanUrl: txId ? `${cfg.hashscanBase}/transaction/${txId}` : null };
        reply.header(H_RESPONSE, b64json({ success: true, transaction: txId, network: payment.network, payer: payment.payer }));
      } else {
        payment = { status: cfg.x402.enabled ? 'free_first_audit' : 'x402_disabled' };
      }

      await store.saveReport(report, { listed: Boolean(req.body.listed), payment });
      const certificate = req.body.publish === false ? { status: 'not_requested' } : await svc.certify(report);
      return reply.code(201).send({ hash: report.integrity.hash, reportUrl: svc.reportUrl(report.integrity.hash), pageUrl: `${cfg.publicUrl}/informe/${report.integrity.hash}`, payment, certificate, report });
    },
  );

  app.get('/api/reports/:hash', async (req, reply) => {
    const r = await store.getReport(req.params.hash);
    if (!r) return reply.code(404).send(err('not_found', 'Bonk. Esta piedra no existe.'));
    reply.header('cache-control', 'public, max-age=31536000, immutable');
    return r;
  });
  app.get('/api/reports/:hash/meta', async (req, reply) => {
    const e = isSha256Hex(req.params.hash) ? store.getEntry(req.params.hash) : null;
    if (!e) return reply.code(404).send(err('not_found', 'Bonk. Esta piedra no existe.'));
    return { ...e, topicId: e.cert?.topicId || svc.topicId(), hcsConfigured: cfg.hedera.configured };
  });
  app.get('/api/reports', async (req, reply) => {
    const account = normalizeAccountId(String(req.query.account || ''));
    if (!account) return reply.code(400).send(err('bad_account', 'Usa ?account=0.0.12345'));
    return { account, reports: store.entriesFor(account).slice(0, 50) };
  });
  app.post('/api/reports/:hash/publish', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req, reply) => {
    const r = await store.getReport(req.params.hash);
    if (!r) return reply.code(404).send(err('not_found', 'Bonk. Esta piedra no existe.'));
    const e = store.getEntry(r.integrity.hash);
    if (e?.cert?.status === 'published') return { certificate: e.cert, alreadyPublished: true };
    const certificate = await svc.certify(r);
    return reply.code(certificate.status === 'published' ? 201 : 200).send({ certificate });
  });

  // Verificación del lado del servidor (comodidad). El verificador independiente del navegador
  // y scripts/verify-certificate.mjs hacen lo mismo sin pasar por este servidor.
  app.get('/api/verify', async (req, reply) => {
    const topic = normalizeAccountId(String(req.query.topic || ''));
    const seq = Number(req.query.seq);
    if (!topic || !Number.isInteger(seq) || seq < 1) return reply.code(400).send(err('bad_query', 'Usa ?topic=0.0.x&seq=N'));
    try {
      const m = await readTopicMessage(svc.mirror, topic, seq);
      if (!m) return reply.code(404).send(err('not_found', 'No existe ese mensaje en el tema.'));
      const parsed = parseCertMessage(m.text);
      if (!parsed.ok) return { ok: false, message: m, error: parsed.error };
      const report = await store.getReport(parsed.msg.reportHash);
      const info = await readTopicInfo(svc.mirror, topic);
      const res = report ? verifyReportAgainstMessage(report, parsed.msg) : { ok: false, checks: [{ name: 'report', ok: false, detail: 'Este servidor no tiene el informe; usa el verificador con el JSON.' }] };
      return { ...res, message: { ...m, parsed: parsed.msg }, topic: { id: topic, submitKey: info?.submit_key?.key || null, memo: info?.memo || '' } };
    } catch (e) {
      return mirrorFailure(reply, e);
    }
  });

  app.get('/api/hall', async () => ({ stones: store.hall().slice(0, 100) }));

  app.get('/api/should-pay', { config: { rateLimit: { max: cfg.auditRateLimitPerMin * 2, timeWindow: '1 minute' } } }, async (req, reply) => {
    const account = normalizeAccountId(String(req.query.account || ''));
    if (!account) return reply.code(400).send(err('bad_account', 'Usa ?account=0.0.12345'));
    try {
      return await shouldPay(svc, account);
    } catch (e) {
      return auditFailure(req, reply, e);
    }
  });

  if (cfg.mcp.enabled) await registerMcp(app, svc);

  app.get('/badge/:file', async (req, reply) => {
    const m = /^(0\.0\.\d{1,12})\.svg$/.exec(req.params.file);
    const account = m && normalizeAccountId(m[1]);
    if (!account) return reply.code(404).send(err('not_found', 'Insignia no encontrada.'));
    const e = store.entriesFor(account)[0];
    const svg = e && e.verdict !== 'none' ? verdictBadge({ verdict: e.verdict, pct: e.thirdPct }) : verdictBadge({ verdict: 'pending' });
    return reply.type('image/svg+xml').header('cache-control', 'public, max-age=300').send(svg);
  });

  app.setNotFoundHandler(async (req, reply) => {
    if (req.url.startsWith('/api/') || req.method !== 'GET') return reply.code(404).send(err('not_found', 'Ruta no encontrada.'));
    return sendPage(reply, '404.html', 404);
  });
  app.setErrorHandler((e, req, reply) => {
    if (e.validation) return reply.code(400).send(err('bad_request', 'Solicitud inválida: revisa los campos.'));
    if (e.statusCode === 429) return reply.code(429).send(err('rate_limited', 'Demasiadas solicitudes. Espera un minuto.'));
    if (e.statusCode === 413) return reply.code(413).send(err('too_large', 'Solicitud demasiado grande.'));
    req.log.error({ e: safeError(e) }, 'error no controlado');
    return reply.code(e.statusCode && e.statusCode < 500 ? e.statusCode : 500).send(err('internal', 'El martillo se resbaló. Algo falló de nuestro lado. No se cobró nada.'));
  });

  function paymentFailed(reply, requirements, resourceUrl, description, reason) {
    const pr = buildPaymentRequired({ requirements, resourceUrl, description, error: reason });
    return reply.code(402).header(H_REQUIRED, b64json(pr)).send({ ...pr, message: `Pago x402 no confirmado (${reason}). No se cobró nada.` });
  }
  function auditFailure(req, reply, e) {
    if (e instanceof AuditError) {
      const status = { not_found: 404, timeout: 504, busy: 503 }[e.code] || 400;
      return reply.code(status).send(err(e.code, e.message));
    }
    return mirrorFailure(reply, e, req);
  }
  function mirrorFailure(reply, e, req) {
    if (e instanceof MirrorError || e?.code === 'budget_exceeded') return reply.code(502).send(err('mirror_unavailable', 'Mirror Node no respondió. No se cobró nada. Reintenta en unos segundos.'));
    req?.log.error({ e: safeError(e) }, 'fallo de auditoría');
    return reply.code(500).send(err('internal', 'El martillo se resbaló. Algo falló de nuestro lado. No se cobró nada.'));
  }
  return app;
}

const err = (code, message) => ({ error: { code, message } });

/** RF-01 (P1): acepta un nombre rúnico de Audithor (0-0-N.<padre>.eth) y lo traduce a 0.0.N sin red. */
function accountFromEns(input) {
  const name = normalizeEnsName(input);
  if (!name) return null;
  const parent = (process.env.ENS_PARENT_NAME || '').toLowerCase();
  const [label, ...rest] = name.split('.');
  if (parent && rest.join('.') !== parent) return null;
  return normalizeAccountId(accountFromLabel(label) || '');
}
