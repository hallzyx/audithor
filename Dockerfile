# Audithor · imagen de producción (Node 22). Dos etapas: compila la SPA (Vite) y ejecuta la API con tsx.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY web ./web
COPY brand ./brand
RUN npm run build:web

FROM node:22-alpine
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0 DATA_DIR=/data
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY tsconfig.json ./
COPY server ./server
COPY config ./config
COPY brand/tokens ./brand/tokens
COPY brand/components ./brand/components
COPY brand/motion ./brand/motion
COPY brand/bindrune ./brand/bindrune
COPY brand/logo ./brand/logo
COPY brand/runes ./brand/runes
COPY brand/package.json ./brand/package.json
COPY scripts ./scripts
COPY --from=build /app/dist/web ./dist/web
RUN mkdir -p /data && chown -R node:node /data
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "--import", "tsx", "server/index.ts"]
