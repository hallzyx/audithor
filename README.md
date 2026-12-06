# Audithor

> Facts are carved in stone.

Audithor audits AI agents on **Hedera**. Given an account ID (`0.0.x`), it reads the account's history from Mirror Node, separates **real third-party income** from **owner-linked income** (wash trading, circular flows), issues a verdict (**Verified / Partial / Suspicious**) with every finding linked to HashScan, charges for the audit through **x402** (settled on Hedera), and records the certificate, the *rune stone*, on a **Hedera Consensus Service** topic that anyone can verify without trusting the server.

Everything runs on **Hedera testnet**. Built for ETHGlobal Agentic Markets (Hedera · Most Profitable Agent, ENS).

---

## Quickstart

```bash
npm i
npm run build:web    # builds the frontend (React + Vite) into dist/web
npm start            # API + frontend at http://localhost:3000
# Development with reload: `npm run dev` (API, :3000) and `npm run dev:web` (Vite, http://localhost:5173)
npm test             # unit tests (synthetic data) + integration against testnet (skipped when offline)
```

With no environment variables you can already audit real testnet accounts: reading Mirror Node needs no keys. The stone is computed and sealed with its SHA-256 hash, but stays **"pending configuration"** until you add Hedera keys (see below).

To try it: open the UI, paste a testnet account (for example `0.0.11553311`, a public account with x402 payments that loop back to their origin) and tick the consent box.

```bash
curl -s -XPOST localhost:3000/api/audits -H 'content-type: application/json' \
  -d '{"account":"0.0.11553311","consent":true}' | jq '.report.verdict'
```

## MVP status by requirement

| ID | Requirement | Status |
|---|---|---|
| RF-01 | `0.0.x` input (and ENS name) | ✅ `0.0.x` with strict validation; ✅ own rune names `0-0-N.<parent>.eth` (offline resolution) |
| RF-02 | History from Mirror Node | ✅ bounded pagination, cache, retries, request budget and time limit |
| RF-03 | Income, costs, margin, unique/recurring clients, concentration | ✅ |
| RF-04 | Source of funds, 2-3 hops | ✅ configurable `maxHops` (2 by default) |
| RF-05 | Circular flows and counterparties with no history | ✅ |
| RF-06 | Verdict + third-party vs linked % | ✅ rules with thresholds in `config/methodology.json` |
| RF-07 | Evidence linked to HashScan | ✅ every finding and every table row |
| RF-08 | x402 charging settled on Hedera, first audit free | ✅ x402 v2, `exact` scheme, Blocky402; real testnet settlement verified (`npm run pay`) |
| RF-09 | Certificate/hash on HCS | ✅ `audithor.cert/v1`; real testnet publication verified, and read back by the verifier |
| RF-10 | Independent verification reading HCS | ✅ browser (direct Mirror Node + WebCrypto) and CLI |
| RF-11 | The auditor agent's own account that earns and spends | ✅ the operator receives x402 and pays the HCS fees |
| RF-12 | ENS subname with service records and rating | ✅ ENSv2 on Sepolia behind `ENS_ENABLED` (ENSIP-26 + `audithor.*`); tested end to end: UserRegistry + resolver proxies, subname `register`, records via `multicall`, read back with viem `getEnsText` |
| RF-13 | The audited party cannot edit their own rating | 🟡 the subname belongs to Audithor's wallet (not the audited party). Fine-grained ENSv2 permissions: availability on Sepolia still to be confirmed |
| RF-14 | MCP query "is it worth paying them?" | ✅ `should_pay` over HTTP (`POST /mcp`) and stdio; also `GET /api/should-pay` |
| RF-15 | Test purchases from other agents | ⏳ pending (`scripts/pay-and-audit.mjs` is the base) |
| RF-16 | Public opt-in ranking | ✅ Hall of Stones (`/hall`), opted-in accounts only |

## Environment variables

Copy `.env.example` to `.env` (the `npm run …` scripts load it with `--env-file-if-exists`). **Secrets live only in environment variables**; `.env` and `data/` are in `.gitignore`. The private key never reaches the browser (`/api/config` exposes public data only).

| Variable | Default | Purpose |
|---|---|---|
| `PORT`, `HOST` | `3000`, `0.0.0.0` | HTTP server |
| `PUBLIC_BASE_URL` | `http://localhost:3000` | Public URL: recorded in the stone as `reportUrl` |
| `DATA_DIR` | `./data` | Reports (JSON), index and state (created topic) |
| `CORS_ORIGINS` | empty | Allowed origins; empty = same origin only |
| `RATE_LIMIT_PER_MIN`, `AUDIT_RATE_LIMIT_PER_MIN` | `30`, `6` | Per-IP limits |
| `TRUST_PROXY` | `false` | `true` behind a proxy (real IP for rate limiting) |
| `HEDERA_NETWORK` | `testnet` | Network (the whole MVP is testnet) |
| `HEDERA_OPERATOR_ID` / `HEDERA_OPERATOR_KEY` | empty | **Auditor agent account**: records stones on HCS and receives x402 |
| `HEDERA_OPERATOR_KEY_TYPE` | `auto` | `auto` / `ecdsa` / `ed25519` |
| `HCS_TOPIC_ID` | empty | Stones topic. Empty: created with the first stone and saved in `DATA_DIR/state.json` |
| `X402_ENABLED` | `false` | Turns charging on |
| `X402_FACILITATOR_URL` | `https://api.testnet.blocky402.com` | Hedera x402 facilitator |
| `X402_PAY_TO` | `HEDERA_OPERATOR_ID` | Account that gets paid |
| `X402_ASSET` / `X402_AMOUNT` | `0.0.0` / `50000000` | HBAR in tinybars (0.5 HBAR) or an HTS token |
| `X402_ASSET_DECIMALS` / `X402_ASSET_SYMBOL` | `8` / `HBAR` | Price formatting |
| `X402_FREE_FIRST` | `true` | First audit of each account is free (RF-08) |
| `X402_FEE_PAYER` | empty | If empty, read from the facilitator's `GET /supported` |
| `AUDIT_RULES_PATH` | `config/methodology.json` | Method thresholds |
| `ENS_ENABLED`, `SEPOLIA_RPC_URL`, `ENS_PRIVATE_KEY`, `ENS_PARENT_NAME` | empty | P1: rune name on Sepolia |
| `MCP_ENABLED` | `true` | Exposes `POST /mcp` |
| `PAYER_ACCOUNT_ID`, `PAYER_PRIVATE_KEY` | empty | Only for the sample x402 client |

## Setting up Hedera (HCS) and the agent account

1. Create a testnet account at <https://portal.hedera.com> (ECDSA) and fund it from the faucet. This is the **auditor agent account**.
2. In `.env`: `HEDERA_OPERATOR_ID=0.0.x` and `HEDERA_OPERATOR_KEY=<DER or hex private key>`.
3. Create the stones topic (submit key = the operator key, so only Audithor can write to it):
   ```bash
   npm run hcs:create-topic      # prints HCS_TOPIC_ID=0.0.y
   ```
   Add `HCS_TOPIC_ID` to `.env`. (If you skip this, the server creates the topic with the first stone and saves it in `data/state.json`.)
4. Restart: every audit records its stone. Earlier pending audits are recorded with the "Record on Hedera" button or `POST /api/reports/{hash}/publish`.

## Charging with x402

- `X402_ENABLED=true` and `X402_PAY_TO` (or the operator). The first audit of each account is free.
- Without payment: `402 Payment Required` with a `PAYMENT-REQUIRED` header (base64 of `PaymentRequired`, x402 v2):
  `{"scheme":"exact","network":"hedera:testnet","amount":"50000000","asset":"0.0.0","payTo":"0.0.x","maxTimeoutSeconds":180,"extra":{"feePayer":"0.0.7162784"}}`.
- The client signs a `TransferTransaction` (transaction payer = the facilitator's `feePayer`) and retries with `PAYMENT-SIGNATURE`. The server calls the facilitator's `/verify`, runs the audit, then `/settle`; if settlement fails it does not deliver the report and nothing is charged. The response carries `PAYMENT-RESPONSE` and the report links the transaction on HashScan.
- Sample client (buyer agent):
  ```bash
  PAYER_ACCOUNT_ID=0.0.x PAYER_PRIVATE_KEY=302e… npm run pay -- 0.0.AGENT --api http://localhost:3000
  ```

## End-to-end demo (for the video)

1. **Control agent (simulated, declared)**: creates on testnet an owner, an agent and owner-funded clients that pay it, plus a circular flow:
   ```bash
   npm run seed            # needs the operator with ~40 HBAR; saves IDs to data/control-accounts.json
   ```
2. **Real honest account**: pick a testnet account with independent clients (your own agent after receiving payments from other teams, or a public account with the owner's opt-in).
3. Audit both in the UI (or `npm run smoke -- 0.0.HONEST 0.0.CONTROL`) and show: the Carved/Crack vs Bonk scene, the evidence table with HashScan links, the rune stone and verification at `/verify` (reads Mirror Node directly).
4. Verification without the server:
   ```bash
   npm run verify -- --topic 0.0.TOPIC --seq N            # downloads the report from the recorded URL
   npm run verify -- --topic 0.0.TOPIC --seq N --report report.json
   ```

## Independent verification (RF-10)

The stone is an `audithor.cert/v1` message on HCS (≤ 1 KB):

```json
{"account":"0.0.x","app":"audithor","engine":"1.0.0","issuedAt":"…","linkedPct":100,"network":"testnet",
 "reportHash":"<sha256>","reportUrl":"https://…/api/reports/<sha256>","schema":"audithor.cert/v1",
 "score":0,"thirdPct":0,"verdict":"suspect","window":{"from":"…","to":"…"}}
```

`reportHash` = SHA-256 of the report as canonical JSON (sorted keys, no whitespace, excluding the `integrity` block). To verify: read `GET {mirror}/api/v1/topics/{topic}/messages/{seq}`, base64-decode it, obtain the report (URL or your own copy), recompute the hash and compare. The topic has a submit key: only Audithor's key can write to it.

## MCP

- HTTP (Streamable, stateless): `POST /mcp`, tool `should_pay({account})`.
- stdio (Claude Desktop or another agent): `npm run mcp` (local) or `AUDITHOR_API=https://your-deployment npm run mcp`.

```json
{ "mcpServers": { "audithor": { "command": "node", "args": ["--import", "tsx", "server/mcp/stdio.ts"], "env": { "AUDITHOR_API": "https://your-deployment" } } } }
```

## Architecture

```
browser (web/, React + TypeScript + Vite, brand kit) ──► Fastify API (server/app.ts) ──► engine (server/audit/)
     │                                          │   x402 (server/x402/) ──► Blocky402 facilitator ──► Hedera
     │                                          │   stone (server/hcs/) ──► HCS (Hiero SDK)
     │                                          │   ENS (server/ens/, P1) ──► Sepolia
     │                                          │   MCP (server/mcp/) ◄── buyer agents
     └── verifier ──────────────► Mirror Node (direct, bypassing Audithor)
```

Details in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md); method and thresholds in [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md) and at `/methodology`; brand in [`docs/BRAND.md`](docs/BRAND.md).

## Economic model (Hedera requirement)

Audithor is an agent with its own Hedera account that **earns and spends**:

| Flow | Account | Direction | Visible on |
|---|---|---|---|
| Audit fees via x402 (0.5 HBAR by default, the first audit of each account free) | `X402_PAY_TO` (operator) | third-party income | HashScan (the facilitator's settlement tx) |
| Recording stones on HCS (`TopicMessageSubmit`, one network fee per stone) | operator | cost | HashScan (topic) |
| Topic creation and ENS records (P1) | operator / ENS wallet | cost | HashScan / Sepolia Etherscan |
| Test purchases from other agents (P1, pending) | operator | cost | HashScan |

Post-hackathon revenue hypotheses: one-off audits via x402, periodic re-certification, and the pre-payment query (MCP) charged to the buyer agent. Audithor can audit itself: its income must come from third parties (other teams), not from the builder.

## Deployment

```bash
docker build -t audithor .
docker run -p 3000:3000 --env-file .env -v audithor-data:/data audithor
```

Full VPS guide (Compose, Dokploy/Traefik, backups, updates): [`docs/DEPLOY.md`](docs/DEPLOY.md).

Any PaaS with Docker or Node 22 works (Render, Fly.io, Railway). Set `PUBLIC_BASE_URL` to the final domain, `TRUST_PROXY=true` behind a proxy, and a persistent volume at `/data`. A real deployment requires the user's own account.

## Security

Strict input validation (`0.0.N`, size limits, JSON schema with no extra properties), CORS closed by default, secure headers (CSP, `nosniff`, `frame-ancestors 'none'`), per-IP rate limiting, 16 KB maximum body, no SSRF (only the configured Mirror Node, validated against `*.hedera.com`, and the facilitator over https), errors without secrets, keys only on the server.

## Tests

| Command | What it covers |
|---|---|
| `npm run test:unit` | Engine with **synthetic data** (declared in `test/fixtures/synthetic-ledger.js`): honest case, wash trading, circular 2 and 3 hops, owner-funded, no history, no income, concentration, same key, x402 via facilitator; API (validation, CORS, x402 402→verify→settle, failed settle); canonical JSON server = browser; HCS message; Mirror client (SSRF, retries, budget); ENS |
| `npm run test:integration` | Real audit against testnet Mirror Node and Blocky402's `GET /supported` (skipped with a message when offline) |
| `npm run smoke` | E2E against a running server |
| `npm run ui:check` | Playwright desktop/mobile screenshots, console and overflow checks |

## Ethics

Findings are linked evidence, not accusations: the report describes observable flows, never intent. Auditing third-party accounts requires confirming permission (opt-in), and the Hall of Stones shows only opted-in accounts. Scoring is rule-based and can produce false positives; every report declares its thresholds and limits.

## AI tooling disclosure

This repository was developed with help from Claude (Anthropic) as a coding assistant: engine, API, UI and documentation were generated and reviewed with AI under the team's direction. The brand kit (`brand/`) was also produced with AI assistance.

## License

MIT. See [LICENSE](LICENSE).
