# Deploying Audithor with Docker

Audithor ships as a single container: a Fastify API (TypeScript run through `tsx`) that also serves the
pre-built React SPA and the brand assets. It is designed for a small VPS behind a reverse proxy and
**for Hedera testnet keys only**.

## 1. Prerequisites

- A Linux VPS (1 vCPU / 1 GB RAM is enough) with Docker Engine and the Compose plugin, ideally running Dokploy.
- A domain pointing at the VPS (for HTTPS, handled by Traefik/Dokploy or your own proxy).
- A Hedera **testnet** operator account (id + private key). Never use mainnet keys.

## 2. Build and run

```bash
git clone <your-fork-or-repo-url> audithor && cd audithor
cp .env.example .env        # then edit .env (see section 3)
docker compose up -d --build
docker compose ps           # should become "healthy"
docker compose exec audithor wget -qO- http://127.0.0.1:3000/api/health
```

The image is built in three stages (production dependencies, SPA build, slim runtime), runs as the
non-root `node` user, and stores all state in the `/data` volume. `.env` and `data/` are excluded by
`.dockerignore`, so secrets are never baked into the image; they are injected at runtime through
`env_file`.

Plain `docker run` equivalent:

```bash
docker build -t audithor .
docker run -d --name audithor -p 127.0.0.1:3000:3000 --env-file .env -v audithor-data:/data --restart unless-stopped audithor
```

## 3. Environment variables

Set these in `.env` (full list and comments in `.env.example`). `PORT`, `HOST` and `DATA_DIR` are fixed by
`docker-compose.yml` (3000, 0.0.0.0, /data).

| Variable | Required | Notes |
| --- | --- | --- |
| `HEDERA_NETWORK` | yes | `testnet`. |
| `HEDERA_OPERATOR_ID` / `HEDERA_OPERATOR_KEY` | for HCS and x402 | Testnet auditor account. Without them the app runs but reports `pending_config`. |
| `HEDERA_OPERATOR_KEY_TYPE` | no | `auto`, `ecdsa` or `ed25519`. |
| `HCS_TOPIC_ID` | no | If empty, a topic is created on the first stone and saved in `/data/state.json`. |
| `PUBLIC_BASE_URL` | yes | Public https URL without trailing slash, e.g. `https://audithor.example.com`. Used for report links engraved on HCS. |
| `TRUST_PROXY` | yes behind a proxy | `true` so rate limiting uses the real client IP. Never set it when the port is exposed directly to the internet. |
| `CORS_ORIGINS` | no | Comma-separated allowed origins. Empty = CORS closed. |
| `RATE_LIMIT_PER_MIN`, `AUDIT_RATE_LIMIT_PER_MIN` | no | Defaults 30 and 6. |
| `X402_ENABLED`, `X402_FACILITATOR_URL`, `X402_PAY_TO`, `X402_ASSET`, `X402_AMOUNT`, `X402_ASSET_DECIMALS`, `X402_ASSET_SYMBOL`, `X402_FREE_FIRST`, `X402_FEE_PAYER` | no | Audit charging. Set `X402_ENABLED=false` to disable. |
| `ENS_ENABLED`, `SEPOLIA_RPC_URL`, `ENS_PRIVATE_KEY`, `ENS_PARENT_NAME` | no | Optional ENS (Sepolia) identity; use a throwaway Sepolia key. |
| `MCP_ENABLED` | no | Exposes the MCP endpoint at `/mcp`. |
| `DATA_DIR` | no | Already `/data` in the container. |

## 4. Dokploy / Traefik (HTTPS)

Dokploy already ships Traefik, which terminates TLS and renews certificates. In Dokploy:

1. Create the application from this repository (Dockerfile or `docker-compose.yml`) and set the environment variables from section 3.
2. Add a domain and point it at **container port 3000** (HTTPS enabled).
3. Set `PUBLIC_BASE_URL` to the public https URL (no trailing slash) and `TRUST_PROXY=true`.
4. Make sure the `/data` volume is persistent (the compose file declares the named volume `audithor-data`).

`docker-compose.yml` only does `expose: 3000` and publishes no host port. Any other reverse proxy
(nginx, Caddy, Traefik) works the same way: proxy to the container on port 3000 and keep `TRUST_PROXY=true`.

## 5. Data and backups

All state lives in the named volume `audithor-data` mounted at `/data`: `reports/`, `index.json`,
`state.json` and `ens-state.json`. The reports are the evidence behind the hashes engraved on HCS, so
back them up.

```bash
# Backup to ./audithor-data-YYYYMMDD.tgz
docker run --rm -v audithor-data:/data -v "$PWD":/backup alpine \
  tar czf /backup/audithor-data-$(date +%Y%m%d).tgz -C /data .

# Restore (into an empty volume)
docker run --rm -v audithor-data:/data -v "$PWD":/backup alpine \
  tar xzf /backup/audithor-data-YYYYMMDD.tgz -C /data
docker compose exec -u root audithor chown -R node:node /data
```

If you replace the named volume with a bind mount, make it writable by uid 1000: `chown -R 1000:1000 ./data`.

## 6. Updating

```bash
git pull
docker compose up -d --build     # on Dokploy: just redeploy
docker image prune -f
```

The volume is preserved across rebuilds.

## 7. Running scripts inside the container

Scripts are included in the image under `scripts/`. Environment variables come from the container, so no
`--env-file` flag is needed:

```bash
docker compose exec audithor node --import tsx scripts/smoke-e2e.mjs
docker compose exec audithor node --import tsx scripts/create-topic.mjs
docker compose exec audithor node --import tsx scripts/verify-certificate.mjs <args>
docker compose logs -f audithor
```

## 8. Security notes

- **Testnet only.** The operator key is a plain environment variable inside the container; do not use
  keys that control real value.
- Keep `.env` out of git and out of the image (`.dockerignore` already enforces the latter). Restrict it
  with `chmod 600 .env`.
- Firewall: allow only 22 (SSH), 80 and 443. When a proxy runs on the same host, publish the app on
  loopback only. The compose file publishes no host port at all.
  Remember that Docker-published ports bypass `ufw` rules.
- Serve over HTTPS via the proxy and set `TRUST_PROXY=true` only when a proxy is actually in front.
- The container runs as the non-root `node` user. Optional hardening: add `read_only: true`, `tmpfs: [/tmp]`
  and `cap_drop: [ALL]` to the service (the app only writes to `/data`).
- Rebuild periodically to pick up base-image and dependency security updates.

## Pay with HashPack (web UI)

Set `WALLETCONNECT_PROJECT_ID` (free at https://cloud.reown.com; add your domain to its allowed origins). When an audit returns `402`, the paywall then shows **Pay with HashPack**: the wallet signs the x402 transfer and the UI retries the audit with the `PAYMENT-SIGNATURE` header. Without the variable the button is hidden and the CLI script remains.
