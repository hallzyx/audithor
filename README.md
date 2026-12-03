# Audithor

> Los hechos se graban en piedra.

Audithor audita a agentes de IA en **Hedera**: dado un ID de cuenta (`0.0.x`), lee su historial en Mirror Node, separa los ingresos de **terceros reales** de los **ligados al dueño** (wash trading, flujos circulares), emite un dictamen (**Verificado / Parcial / Sospechoso**) con cada hallazgo enlazado a HashScan, cobra la auditoría por **x402** (liquidación en Hedera) y graba el certificado, la *piedra rúnica*, en un tema de **Hedera Consensus Service** que cualquiera puede verificar sin confiar en el servidor.

Todo funciona en **Hedera testnet**. Construido para ETHGlobal Agentic Markets (Hedera · Most Profitable Agent, ENS).

---

## Quickstart

```bash
npm i
npm run dev          # http://localhost:3000
npm test             # unitarias (datos sintéticos) + integración contra testnet (se omiten si no hay red)
```

Sin ninguna variable de entorno ya puedes auditar cuentas reales de testnet: la lectura de Mirror Node no necesita llaves. La piedra se calcula y se firma con su hash SHA-256, pero queda **«pendiente de configurar»** hasta que pongas las llaves de Hedera (ver abajo).

Para probar: abre la UI, pega una cuenta de testnet (p. ej. `0.0.11553311`, una cuenta pública con pagos x402 que vuelven al origen) y marca el consentimiento.

```bash
curl -s -XPOST localhost:3000/api/audits -H 'content-type: application/json' \
  -d '{"account":"0.0.11553311","consent":true}' | jq '.report.verdict'
```

## Estado del MVP por requisito

| RF | Requisito | Estado |
|---|---|---|
| RF-01 | Entrada `0.0.x` (y nombre ENS) | ✅ `0.0.x` con validación estricta; ✅ nombres rúnicos propios `0-0-N.<padre>.eth` (resolución sin red) |
| RF-02 | Historial desde Mirror Node | ✅ paginación acotada, caché, reintentos, presupuesto y tiempo máximo |
| RF-03 | Ingresos, costos, margen, clientes únicos/recurrentes, concentración | ✅ |
| RF-04 | Origen de fondos 2-3 saltos | ✅ `maxHops` configurable (2 por defecto) |
| RF-05 | Flujos circulares y contrapartes sin historial | ✅ |
| RF-06 | Dictamen + % terceros vs vinculados | ✅ reglas con umbrales en `config/methodology.json` |
| RF-07 | Evidencias enlazadas a HashScan | ✅ cada hallazgo y cada fila de la tabla |
| RF-08 | Cobro x402 con liquidación en Hedera, primera gratis | ✅ implementado (x402 v2, esquema `exact`, Blocky402); ⚠️ liquidación real no probada aquí (requiere cuenta pagadora con HBAR) |
| RF-09 | Certificado/hash en HCS | ✅ implementado (`audithor.cert/v1`); ⚠️ publicación real no probada aquí (requiere llaves) |
| RF-10 | Verificación independiente leyendo HCS | ✅ navegador (Mirror Node directo + WebCrypto) y CLI |
| RF-11 | Cuenta propia del agente auditor que cobra y gasta | ✅ el operador recibe x402 y paga las comisiones de HCS; ⚠️ requiere llaves |
| RF-12 | Subnombre ENS con registros de servicio y calificación | ✅ implementado detrás de `ENS_ENABLED` (ENSIP-26 + `audithor.*`); ⚠️ no probado en Sepolia |
| RF-13 | El auditado no puede editar su calificación | 🟡 el subnombre pertenece a la wallet de Audithor (no al auditado). Permisos ENSv2 finos: pendiente de confirmar disponibilidad en Sepolia |
| RF-14 | Consulta MCP «¿conviene pagarle?» | ✅ `should_pay` por HTTP (`POST /mcp`) y stdio; también `GET /api/should-pay` |
| RF-15 | Compras de prueba a otros agentes | ⏳ pendiente (el cliente `scripts/pay-and-audit.mjs` es la base) |
| RF-16 | Ranking público opt-in | ✅ Salón de Piedras (`/salon`), solo cuentas con opt-in |

## Variables de entorno

Copia `.env.example` a `.env` (los scripts `npm run …` lo cargan con `--env-file-if-exists`). **Los secretos van solo en variables de entorno**; `.env` y `data/` están en `.gitignore`. La llave privada nunca llega al navegador (`/api/config` solo expone datos públicos).

| Variable | Por defecto | Para qué |
|---|---|---|
| `PORT`, `HOST` | `3000`, `0.0.0.0` | Servidor HTTP |
| `PUBLIC_BASE_URL` | `http://localhost:3000` | URL pública: se graba en la piedra como `reportUrl` |
| `DATA_DIR` | `./data` | Informes (JSON), índice y estado (tema creado) |
| `CORS_ORIGINS` | vacío | Orígenes permitidos; vacío = solo mismo origen |
| `RATE_LIMIT_PER_MIN`, `AUDIT_RATE_LIMIT_PER_MIN` | `30`, `6` | Límites por IP |
| `TRUST_PROXY` | `false` | `true` detrás de un proxy (IP real para el rate limit) |
| `HEDERA_NETWORK` | `testnet` | Red (todo el MVP es testnet) |
| `HEDERA_OPERATOR_ID` / `HEDERA_OPERATOR_KEY` | vacío | **Cuenta del agente auditor**: graba piedras en HCS y cobra x402 |
| `HEDERA_OPERATOR_KEY_TYPE` | `auto` | `auto` / `ecdsa` / `ed25519` |
| `HCS_TOPIC_ID` | vacío | Tema de piedras. Vacío: se crea en la primera piedra y se guarda en `DATA_DIR/state.json` |
| `X402_ENABLED` | `false` | Activa el cobro |
| `X402_FACILITATOR_URL` | `https://api.testnet.blocky402.com` | Facilitador x402 de Hedera |
| `X402_PAY_TO` | `HEDERA_OPERATOR_ID` | Cuenta que cobra |
| `X402_ASSET` / `X402_AMOUNT` | `0.0.0` / `50000000` | HBAR en tinybars (0,5 HBAR) o un token HTS |
| `X402_ASSET_DECIMALS` / `X402_ASSET_SYMBOL` | `8` / `HBAR` | Formato del precio |
| `X402_FREE_FIRST` | `true` | Primera auditoría de cada cuenta gratis (RF-08) |
| `X402_FEE_PAYER` | vacío | Si vacío se lee de `GET /supported` del facilitador |
| `AUDIT_RULES_PATH` | `config/methodology.json` | Umbrales del método |
| `ENS_ENABLED`, `SEPOLIA_RPC_URL`, `ENS_PRIVATE_KEY`, `ENS_PARENT_NAME` | vacío | P1: nombre rúnico en Sepolia |
| `MCP_ENABLED` | `true` | Expone `POST /mcp` |
| `PAYER_ACCOUNT_ID`, `PAYER_PRIVATE_KEY` | vacío | Solo para el cliente x402 de ejemplo |

## Configurar Hedera (HCS) y la cuenta del agente

1. Crea una cuenta de testnet en <https://portal.hedera.com> (ECDSA) y fondéala con el faucet. Esa es la **cuenta del agente auditor**.
2. En `.env`: `HEDERA_OPERATOR_ID=0.0.x` y `HEDERA_OPERATOR_KEY=<llave privada DER o hex>`.
3. Crea el tema de piedras (submit key = llave del operador, así solo Audithor puede grabar):
   ```bash
   npm run hcs:create-topic      # imprime HCS_TOPIC_ID=0.0.y
   ```
   Añade `HCS_TOPIC_ID` al `.env`. (Si no lo haces, el servidor lo crea con la primera piedra y lo guarda en `data/state.json`.)
4. Reinicia: cada auditoría graba su piedra. Las auditorías previas pendientes se graban con el botón «Grabar en HCS» o `POST /api/reports/{hash}/publish`.

## Cobro por x402

- `X402_ENABLED=true` y `X402_PAY_TO` (o el operador). La primera auditoría de cada cuenta es gratuita.
- Sin pago: `402 Payment Required` con cabecera `PAYMENT-REQUIRED` (base64 de `PaymentRequired`, x402 v2):
  `{"scheme":"exact","network":"hedera:testnet","amount":"50000000","asset":"0.0.0","payTo":"0.0.x","maxTimeoutSeconds":180,"extra":{"feePayer":"0.0.7162784"}}`.
- El cliente firma una `TransferTransaction` (pagador de la tx = `feePayer` del facilitador) y reintenta con `PAYMENT-SIGNATURE`. El servidor llama a `/verify` del facilitador, ejecuta la auditoría y luego `/settle`; si la liquidación falla no entrega el informe y no se cobra nada. La respuesta lleva `PAYMENT-RESPONSE` y el informe enlaza la transacción en HashScan.
- Cliente de ejemplo (agente comprador):
  ```bash
  PAYER_ACCOUNT_ID=0.0.x PAYER_PRIVATE_KEY=302e… npm run pay -- 0.0.AGENTE --api http://localhost:3000
  ```

## Demo end-to-end (para el video)

1. **Agente de control (simulado, declarado)**: crea en testnet un dueño, un agente y clientes fondeados por el dueño que le pagan, más un flujo circular:
   ```bash
   npm run seed            # requiere el operador con ~40 HBAR; guarda IDs en data/control-accounts.json
   ```
2. **Cuenta honesta real**: elige una cuenta de testnet con clientes independientes (tu propio agente tras recibir pagos de otros equipos, o una cuenta pública con opt-in del dueño).
3. Audita ambas en la UI (o `npm run smoke -- 0.0.HONESTA 0.0.CONTROL`) y muestra: escena Grabado/Grieta vs Bonk, tabla de evidencias con enlaces a HashScan, piedra rúnica y verificación en `/verificar` (lee Mirror Node directo).
4. Verificación sin el servidor:
   ```bash
   npm run verify -- --topic 0.0.TEMA --seq N            # descarga el informe de la URL grabada
   npm run verify -- --topic 0.0.TEMA --seq N --report informe.json
   ```

## Verificación independiente (RF-10)

La piedra es un mensaje `audithor.cert/v1` en HCS (≤ 1 KB):

```json
{"account":"0.0.x","app":"audithor","engine":"1.0.0","issuedAt":"…","linkedPct":100,"network":"testnet",
 "reportHash":"<sha256>","reportUrl":"https://…/api/reports/<sha256>","schema":"audithor.cert/v1",
 "score":0,"thirdPct":0,"verdict":"suspect","window":{"from":"…","to":"…"}}
```

`reportHash` = SHA-256 del informe en JSON canónico (claves ordenadas, sin espacios, excluyendo el bloque `integrity`). Para verificar: leer `GET {mirror}/api/v1/topics/{tema}/messages/{seq}`, decodificar base64, obtener el informe (URL o copia propia), recalcular el hash y comparar. El tema tiene submit key: solo la llave de Audithor puede grabar en él.

## MCP

- HTTP (Streamable, sin estado): `POST /mcp`, herramienta `should_pay({account})`.
- stdio (Claude Desktop u otro agente): `npm run mcp` (local) o `AUDITHOR_API=https://tu-despliegue npm run mcp`.

```json
{ "mcpServers": { "audithor": { "command": "node", "args": ["server/mcp/stdio.js"], "env": { "AUDITHOR_API": "https://tu-despliegue" } } } }
```

## Arquitectura

```
navegador (public/, vanilla + brand kit) ──► API Fastify (server/app.js) ──► motor (server/audit/)
     │                                          │   x402 (server/x402/) ──► facilitador Blocky402 ──► Hedera
     │                                          │   piedra (server/hcs/) ──► HCS (SDK Hiero)
     │                                          │   ENS (server/ens/, P1) ──► Sepolia
     │                                          │   MCP (server/mcp/) ◄── agentes compradores
     └── verificador ──────────────► Mirror Node (directo, sin pasar por Audithor)
```

Detalle en [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md); método y umbrales en [`docs/METODOLOGIA.md`](docs/METODOLOGIA.md) y en `/metodologia`; marca en [`docs/BRAND.md`](docs/BRAND.md).

## Modelo económico (requisito de Hedera)

Audithor es un agente con cuenta propia en Hedera que **gana y gasta**:

| Flujo | Cuenta | Dirección | Visible en |
|---|---|---|---|
| Cobro de auditorías por x402 (0,5 HBAR por defecto, la primera de cada cuenta gratis) | `X402_PAY_TO` (operador) | ingreso de terceros | HashScan (tx de liquidación del facilitador) |
| Grabado de piedras en HCS (`TopicMessageSubmit`, una comisión de red por piedra) | operador | costo | HashScan (tema) |
| Creación del tema y registros ENS (P1) | operador / wallet ENS | costo | HashScan / Etherscan Sepolia |
| Compras de prueba a otros agentes (P1, pendiente) | operador | costo | HashScan |

Hipótesis de ingresos tras el hackathon: auditoría puntual por x402, re-certificación periódica y consulta previa al pago (MCP) cobrada al agente comprador. Audithor puede auditarse a sí mismo: sus ingresos deben venir de terceros (otros equipos), no del constructor.

## Despliegue

```bash
docker build -t audithor .
docker run -p 3000:3000 --env-file .env -v audithor-data:/data audithor
```

Cualquier PaaS con Docker o Node 22 sirve (Render, Fly.io, Railway). Pon `PUBLIC_BASE_URL` con el dominio final, `TRUST_PROXY=true` detrás de proxy y un volumen persistente en `/data`. El despliegue real requiere la cuenta del usuario.

## Seguridad

Validación estricta de entradas (`0.0.N`, límites de tamaño, JSON schema sin propiedades extra), CORS cerrado por defecto, cabeceras seguras (CSP, `nosniff`, `frame-ancestors 'none'`), rate limiting por IP, cuerpo máximo de 16 KB, sin SSRF (solo el Mirror Node configurado, validado contra `*.hedera.com`, y el facilitador por https), errores sin secretos, llaves solo en el servidor.

## Pruebas

| Comando | Qué cubre |
|---|---|
| `npm run test:unit` | Motor con **datos sintéticos** (declarados en `test/fixtures/synthetic-ledger.js`): caso honesto, wash trading, circular 2 y 3 saltos, fondeado por el dueño, sin historial, sin ingresos, concentración, misma llave, x402 vía facilitador; API (validación, CORS, x402 402→verify→settle, settle fallido); JSON canónico servidor = navegador; mensaje HCS; Mirror client (SSRF, reintentos, presupuesto); ENS |
| `npm run test:integration` | Auditoría real contra Mirror Node de testnet y `GET /supported` de Blocky402 (se omiten con mensaje si no hay red) |
| `npm run smoke` | E2E contra un servidor en marcha |
| `npm run ui:check` | Capturas Playwright escritorio/móvil, consola y desbordes |

## Ética

Los hallazgos son evidencia enlazada, no acusaciones: el informe describe flujos observables, nunca intenciones. Auditar cuentas de terceros exige confirmar permiso (opt-in) y el Salón de Piedras solo muestra cuentas con opt-in. El scoring es por reglas y puede dar falsos positivos; cada informe declara umbrales y límites.

## Uso de herramientas de IA

Este repositorio se desarrolló con ayuda de Claude (Anthropic) como asistente de programación: motor, API, UI y documentación fueron generados y revisados con IA bajo dirección del equipo. El brand kit (`brand/`) también se produjo con asistencia de IA.

## Licencia

MIT
