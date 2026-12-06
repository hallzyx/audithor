# syntax=docker/dockerfile:1
# Audithor production image (Node 22, Alpine). Three stages:
#   deps  - production-only node_modules (includes tsx, which runs the TypeScript server)
#   build - full install + Vite build of the React SPA into dist/web
#   final - slim runtime: server sources, config, brand assets, built SPA, non-root user
#
# --ignore-scripts: npm blocks/doesn't need dependency lifecycle scripts here (protobufjs'
# postinstall is only a version-check helper; esbuild/rolldown ship prebuilt binaries as
# optional dependencies). Skipping them keeps the build deterministic and safe.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
# The SPA imports brand/bindrune and brand/motion at build time.
COPY brand ./brand
COPY web ./web
RUN npm run build:web

FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    DATA_DIR=/data
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json tsconfig.json ./
COPY server ./server
COPY config ./config
COPY scripts ./scripts
# Brand: only what the server serves under /brand/* or imports (badge component).
COPY brand/package.json ./brand/package.json
COPY brand/tokens ./brand/tokens
COPY brand/components ./brand/components
COPY brand/motion ./brand/motion
COPY brand/bindrune ./brand/bindrune
COPY brand/logo ./brand/logo
COPY brand/runes ./brand/runes
COPY --from=build /app/dist/web ./dist/web
# /data is the persistent volume (reports, index.json, state.json, ens-state.json).
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" >/dev/null || exit 1
CMD ["node", "--import", "tsx", "server/index.ts"]
