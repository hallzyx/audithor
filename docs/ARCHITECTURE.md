# Audithor architecture

## Components

| Module | File | Responsibility |
|---|---|---|
| Config | `server/config.ts`, `config/methodology.json` | Environment variables, method thresholds, `publicConfig()` (the only thing the browser sees) |
| Mirror client | `server/audit/mirror.ts` | `GET` against Mirror Node with TTL/LRU cache, retries with backoff (429/5xx), concurrency 6, per-audit request budget, path validation (anti-SSRF) |
| Ledger | `server/audit/ledger.ts` | Domain interface (`account`, `agentTransactions`, `firstCredits`, `recentTransactions`, `accountsByKey`, `token`). Tests use a synthetic in-memory implementation |
| Flows | `server/audit/flows.ts` | Normalizes each transaction per asset: subtracts the tx payer's fee, drops system accounts (≤ 0.0.1000) and staking rewards. An x402 payment (tx paid by the facilitator) is thus attributed to the real client |
| Engine | `server/audit/engine.ts` | Income/outflows, owner (creator if not a hub, same key, declared), funding-origin tracing, per-counterparty classification |
| Rules | `server/audit/rules.ts` | Verdict and score with configurable thresholds |
| Report | `server/audit/report.ts` | `audithor.report/v1` JSON: metrics, verdict, findings with evidence, income table, thresholds, limits, canonical hash |
| Rune stone | `server/hcs/certificate.ts`, `server/hcs/hedera.ts` | `audithor.cert/v1` message, publishing with `@hiero-ledger/sdk`, reading/verifying from Mirror Node |
| x402 | `server/x402/payment.ts`, `server/x402/facilitator.ts` | HTTP v2 transport (`PAYMENT-REQUIRED`, `PAYMENT-SIGNATURE`, `PAYMENT-RESPONSE`), `Facilitator` interface + `HttpFacilitator` (Blocky402) |
| ENS (P1) | `server/ens/ens.ts` | ENSv2 (Sepolia) subname `<0-0-N>.<parent>.eth` with viem: UserRegistry + PermissionedResolver proxies via VerifiableFactory, `register`, ENSIP-26 and `audithor.*` records via `multicall`; registrations are serialized (one wallet, one nonce sequence) |
| MCP (P1) | `server/mcp/*` | `should_pay` over Streamable HTTP and stdio |
| Store | `server/store.ts` | Reports in `DATA_DIR/reports/<hash>.json`, index and state; atomic writes |
| API | `server/app.ts` | Fastify: routes, security, static files, SPA fallback |
| UI | `web/` | React + TypeScript + Vite SPA on top of the brand kit (`/brand/...`) |

## Anatomy of an audit

```
POST /api/audits {account, consent, owners?, listed?}
  ├─ validation (0.0.N, consent, strict schema) + rate limit
  ├─ x402: first audit of the account? → free
  │        otherwise: no PAYMENT-SIGNATURE → 402 + PAYMENT-REQUIRED
  │                   with signature → matches requirements → facilitator /verify
  ├─ engine (≤ 45 s, ≤ 450 Mirror Node requests)
  │    1. account + window transactions (≤ 20 pages)
  │    2. income/outflows per asset and counterparty (fees excluded)
  │    3. owner: creator (if not a hub), same key, declared
  │    4. per client (≤ 40): owner/key → direct circular → funding origin (BFS, maxHops)
  │       → no own history → third party
  │    5. metrics, verdict, findings, canonical hash
  ├─ x402: facilitator /settle (on failure: 402, no report, no charge)
  ├─ store report
  └─ rune stone: HCS if keys are present (creates topic if missing) · otherwise "pending configuration"
     └─ ENS in the background if ENS_ENABLED
```

## Endpoints

| Method | Route | Description |
|---|---|---|
| GET | `/api/health`, `/api/config`, `/api/methodology` | Status, public config, thresholds |
| POST | `/api/audits` | Audit (x402 when enabled) |
| GET | `/api/reports/:hash` | Report JSON (immutable) |
| GET | `/api/reports/:hash/meta` | Rune stone, payment and ENS status |
| GET | `/api/reports?account=0.0.x` | An account's history |
| POST | `/api/reports/:hash/publish` | Engraves (or retries) the rune stone on HCS |
| GET | `/api/verify?topic=&seq=` | Server-side verification (convenience) |
| GET | `/api/hall` | Hall of Stones (opt-in) |
| GET | `/api/should-pay?account=` | Pre-payment check |
| POST | `/mcp` | MCP Streamable HTTP |
| GET | `/badge/0.0.x.svg` | Badge of the latest verdict |

SPA pages: `/`, `/report/:hash`, `/verify`, `/hall`, `/methodology`, 404 (Spanish aliases `/informe`, `/verificar`, `/salon`, `/metodologia` still redirect).

## Decisions

- **No database**: JSON files on a volume; enough for the hackathon.
- **Typed end to end**: the backend is Fastify + TypeScript (run with `tsx`); the frontend is React + TypeScript built by Vite into `dist/web`, which Fastify serves with an SPA fallback. The brand kit is served as-is under `/brand/`.
- **Report hash, not the report**, goes on HCS: messages are ≤ 1 KB and the report can be large. The report is immutable and addressed by its hash.
- **Verification without trusting the server**: the browser reads the topic straight from Mirror Node (CORS `*`) and recomputes the SHA-256 with WebCrypto; the CLI does the same in Node.
