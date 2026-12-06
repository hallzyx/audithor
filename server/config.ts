// Central Audithor configuration. Every secret arrives via environment variables;
// none of this is sent to the browser except what publicConfig() exposes.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/** Project root: first ancestor directory with package.json (valid from source and compiled). */
function findRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  while (!existsSync(path.join(dir, 'package.json'))) {
    const up = path.dirname(dir);
    if (up === dir) throw new Error('package.json not found');
    dir = up;
  }
  return dir;
}
export const ROOT = findRoot();
export const ENGINE_VERSION = '1.0.0';
export const REPORT_SCHEMA = 'audithor.report/v1';
export const HCS_SCHEMA = 'audithor.cert/v1';

const MIRRORS = {
  testnet: 'https://testnet.mirrornode.hedera.com',
  mainnet: 'https://mainnet.mirrornode.hedera.com',
  previewnet: 'https://previewnet.mirrornode.hedera.com',
};

function bool(v, def = false) {
  if (v === undefined || v === '') return def;
  return /^(1|true|yes|on)$/i.test(String(v));
}
function int(v, def) {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
}

export function loadRules(file = process.env.AUDIT_RULES_PATH) {
  const p = file ? path.resolve(file) : path.join(ROOT, 'config', 'methodology.json');
  const raw = JSON.parse(readFileSync(p, 'utf8'));
  delete raw.$comment;
  if (raw.knownHubs) delete raw.knownHubs.$comment;
  return raw;
}

export function loadConfig(env = process.env) {
  const network = (env.HEDERA_NETWORK || 'testnet').toLowerCase();
  if (!MIRRORS[network]) throw new Error(`Invalid HEDERA_NETWORK: ${network}`);
  // Mirror Node can only be switched to an https host of hedera.com or to localhost in dev (anti-SSRF).
  const mirrorUrl = (env.MIRROR_NODE_URL || MIRRORS[network]).replace(/\/+$/, '');
  const u = new URL(mirrorUrl);
  const okHost = /(^|\.)hedera\.com$/.test(u.hostname) || (env.NODE_ENV !== 'production' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname));
  if (!okHost) throw new Error(`MIRROR_NODE_URL no permitido: ${u.hostname}`);

  const operatorId = env.HEDERA_OPERATOR_ID || '';
  const operatorKey = env.HEDERA_OPERATOR_KEY || '';
  const publicUrl = (env.PUBLIC_BASE_URL || `http://localhost:${int(env.PORT, 3000)}`).replace(/\/+$/, '');
  const rules = loadRules(env.AUDIT_RULES_PATH);

  return {
    env: env.NODE_ENV || 'development',
    port: int(env.PORT, 3000),
    host: env.HOST || '0.0.0.0',
    publicUrl,
    network,
    mirrorUrl,
    hashscanBase: `https://hashscan.io/${network}`,
    dataDir: path.resolve(env.DATA_DIR || path.join(ROOT, 'data')),
    corsOrigins: (env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
    rateLimitPerMin: int(env.RATE_LIMIT_PER_MIN, 30),
    auditRateLimitPerMin: int(env.AUDIT_RATE_LIMIT_PER_MIN, 6),
    trustProxy: bool(env.TRUST_PROXY, false),
    rules,
    hedera: {
      operatorId,
      operatorKey,
      operatorKeyType: (env.HEDERA_OPERATOR_KEY_TYPE || 'auto').toLowerCase(),
      topicId: env.HCS_TOPIC_ID || '',
      configured: Boolean(operatorId && operatorKey),
    },
    x402: {
      enabled: bool(env.X402_ENABLED, false),
      facilitatorUrl: (env.X402_FACILITATOR_URL || 'https://api.testnet.blocky402.com').replace(/\/+$/, ''),
      payTo: env.X402_PAY_TO || operatorId,
      asset: env.X402_ASSET || '0.0.0',
      amount: env.X402_AMOUNT || '50000000', // 0.5 HBAR in tinybars
      assetDecimals: int(env.X402_ASSET_DECIMALS, 8),
      assetSymbol: env.X402_ASSET_SYMBOL || 'HBAR',
      freeFirstAudit: bool(env.X402_FREE_FIRST, true),
      feePayer: env.X402_FEE_PAYER || '', // if empty, taken from the facilitator's GET /supported
      maxTimeoutSeconds: int(env.X402_MAX_TIMEOUT_SECONDS, 180),
    },
    ens: {
      enabled: bool(env.ENS_ENABLED, false),
      rpcUrl: env.SEPOLIA_RPC_URL || '',
      privateKey: env.ENS_PRIVATE_KEY || '',
      parentName: env.ENS_PARENT_NAME || '',
    },
    mcp: { enabled: bool(env.MCP_ENABLED, true) },
    // WalletConnect project ID (public by design): lets the browser pay x402 with HashPack.
    walletConnectProjectId: env.WALLETCONNECT_PROJECT_ID || '',
  };
}

/** The only thing the browser sees. Never includes keys. */
export function publicConfig(cfg) {
  return {
    network: cfg.network,
    mirrorUrl: cfg.mirrorUrl,
    hashscanBase: cfg.hashscanBase,
    engineVersion: ENGINE_VERSION,
    reportSchema: REPORT_SCHEMA,
    hcs: { configured: cfg.hedera.configured, topicId: cfg.hedera.topicId || null },
    x402: {
      enabled: cfg.x402.enabled,
      price: cfg.x402.enabled ? formatPrice(cfg.x402) : null,
      freeFirstAudit: cfg.x402.freeFirstAudit,
    },
    ens: { enabled: cfg.ens.enabled, parentName: cfg.ens.parentName || null },
    wallet: { walletConnectProjectId: cfg.walletConnectProjectId || null },
    windowDays: cfg.rules.windowDays,
  };
}

export function formatPrice(x) {
  const n = Number(x.amount) / 10 ** x.assetDecimals;
  return `${n.toLocaleString('en-US', { maximumFractionDigits: 6 })} ${x.assetSymbol}`;
}

export function hasFile(p) {
  return existsSync(p);
}
