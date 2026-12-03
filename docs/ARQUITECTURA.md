# Arquitectura de Audithor

## Componentes

| Módulo | Archivo | Responsabilidad |
|---|---|---|
| Config | `server/config.js`, `config/methodology.json` | Variables de entorno, umbrales del método, `publicConfig()` (lo único que ve el navegador) |
| Mirror client | `server/audit/mirror.js` | `GET` a Mirror Node con caché TTL/LRU, reintentos con backoff (429/5xx), concurrencia 6, presupuesto de peticiones por auditoría, validación de rutas (anti-SSRF) |
| Ledger | `server/audit/ledger.js` | Interfaz de dominio (`account`, `agentTransactions`, `firstCredits`, `recentTransactions`, `accountsByKey`, `token`). Los tests usan una implementación sintética en memoria |
| Flujos | `server/audit/flows.js` | Normaliza cada transacción por activo: descuenta la comisión del pagador de la tx, quita cuentas de sistema (≤ 0.0.1000) y recompensas de staking. Así un pago x402 (tx pagada por el facilitador) se atribuye al cliente real |
| Motor | `server/audit/engine.js` | Ingresos/egresos, dueño (creador no concentrador, misma llave, declarados), rastreo de origen de fondos, clasificación por contraparte |
| Reglas | `server/audit/rules.js` | Dictamen y puntaje con umbrales configurables |
| Informe | `server/audit/report.js` | JSON `audithor.report/v1`: métricas, dictamen, hallazgos con evidencias, tabla de ingresos, umbrales, límites, hash canónico |
| Piedra | `server/hcs/certificate.js`, `server/hcs/hedera.js` | Mensaje `audithor.cert/v1`, publicación con `@hiero-ledger/sdk`, lectura/verificación desde Mirror Node |
| x402 | `server/x402/payment.js`, `server/x402/facilitator.js` | Transporte HTTP v2 (`PAYMENT-REQUIRED`, `PAYMENT-SIGNATURE`, `PAYMENT-RESPONSE`), interfaz `Facilitator` + `HttpFacilitator` (Blocky402) |
| ENS (P1) | `server/ens/ens.js` | Subnombre en Sepolia con viem, registros ENSIP-26 y `audithor.*` |
| MCP (P1) | `server/mcp/*` | `should_pay` por Streamable HTTP y stdio |
| Store | `server/store.js` | Informes en `DATA_DIR/reports/<hash>.json`, índice y estado; escrituras atómicas |
| API | `server/app.js` | Fastify: rutas, seguridad, estáticos, páginas |
| UI | `public/` | HTML/CSS/JS vanilla sobre el brand kit (`/brand/...`) |

## Flujo de una auditoría

```
POST /api/audits {account, consent, owners?, listed?}
  ├─ validación (0.0.N, consentimiento, esquema estricto) + rate limit
  ├─ x402: ¿primera auditoría de la cuenta? → gratis
  │        si no: sin PAYMENT-SIGNATURE → 402 + PAYMENT-REQUIRED
  │               con firma → coincide con requisitos → facilitador /verify
  ├─ motor (≤ 45 s, ≤ 450 peticiones a Mirror Node)
  │    1. cuenta + transacciones de la ventana (≤ 20 páginas)
  │    2. ingresos/egresos por activo y contraparte (sin comisiones)
  │    3. dueño: creador (si no es concentrador), misma llave, declaradas
  │    4. por cliente (≤ 40): dueño/llave → circular directo → origen de fondos (BFS, maxHops)
  │       → sin historial propio → tercero
  │    5. métricas, dictamen, hallazgos, hash canónico
  ├─ x402: facilitador /settle (si falla: 402, sin informe, sin cobro)
  ├─ guardar informe
  └─ piedra: HCS si hay llaves (crea tema si falta) · si no, «pendiente de configurar»
     └─ ENS en segundo plano si ENS_ENABLED
```

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/health`, `/api/config`, `/api/methodology` | Estado, config pública, umbrales |
| POST | `/api/audits` | Auditoría (x402 si está activo) |
| GET | `/api/reports/:hash` | Informe JSON (inmutable) |
| GET | `/api/reports/:hash/meta` | Estado de piedra, pago y ENS |
| GET | `/api/reports?account=0.0.x` | Historial de una cuenta |
| POST | `/api/reports/:hash/publish` | Graba (o reintenta) la piedra en HCS |
| GET | `/api/verify?topic=&seq=` | Verificación del lado del servidor (comodidad) |
| GET | `/api/hall` | Salón de Piedras (opt-in) |
| GET | `/api/should-pay?account=` | Consulta previa al pago |
| POST | `/mcp` | MCP Streamable HTTP |
| GET | `/badge/0.0.x.svg` | Insignia del último dictamen |

Páginas: `/`, `/informe/:hash`, `/verificar`, `/salon`, `/metodologia`, 404.

## Decisiones

- **Sin base de datos**: archivos JSON en un volumen; suficiente para el hackathon.
- **Sin build step**: ES modules en el navegador; el brand kit se sirve tal cual en `/brand/`.
- **Hash del informe, no el informe**, en HCS: los mensajes son ≤ 1 KB y el informe puede ser grande. El informe es inmutable y direccionado por su hash.
- **Verificación sin confiar en el servidor**: el navegador lee el tema directamente de Mirror Node (CORS `*`) y recalcula el SHA-256 con WebCrypto; el CLI hace lo mismo en Node.
