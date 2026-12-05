# Audithor · Guía de marca para devs

Dirección: **Saga Rúnica + Bonk**. Audithor es el *Thing* (la asamblea nórdica que decía la ley): lee el historial, dicta y graba el dictamen en una **piedra rúnica** (HCS + ENS). Brand book completo: abre `brand/index.html`.

## 1. Instalar en 2 minutos

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap">
<link rel="stylesheet" href="/brand/tokens/tokens.css">
<link rel="stylesheet" href="/brand/components/components.css">
<link rel="stylesheet" href="/brand/motion/bonk.css"> <!-- solo si muestras la escena del dictamen -->
<link rel="icon" href="/brand/logo/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/brand/logo/apple-touch-icon.png">
<meta property="og:image" content="https://<dominio>/brand/logo/og-image.png">
```

- `<html lang="es" data-theme="dark">` (por defecto). Modo claro opcional «pergamino»: `data-theme="light"`.
- `<body class="aud-body">` aplica fondo, color y tipografía base.
- Iconos: pega el contenido de `brand/runes/sprite.svg` al inicio de `<body>` (o sirve el sprite y usa `href="/brand/runes/sprite.svg#aud-i-martillo"` desde el mismo origen) y usa `<svg class="aud-icon" aria-hidden="true"><use href="#aud-i-martillo"/></svg>`.
- JS (ES modules, sin dependencias): `brand/bindrune/bindrune.js`, `brand/components/badge.js`, `brand/motion/bonk.js`. En Node/API: `import { bindrune } from '@audithor/brand/bindrune'` (o ruta relativa).
- **Tailwind** (opcional): `presets: [require('./brand/tokens/tailwind.preset.cjs')]` → `bg-aud-bg text-aud-text bg-aud-accent text-aud-verified font-display font-mono shadow-aud-2`. Importa igualmente `tokens.css`: los colores semánticos son `var(--aud-*)`.
- Tokens en JS (React Native, emails, PDF del certificado): lee `brand/tokens/tokens.json`.

## 2. Tokens clave

| Rol | Variable | Oscuro | Claro |
|---|---|---|---|
| Fondo | `--aud-bg` | #1C2023 granito | #F4EFE4 pergamino |
| Superficie | `--aud-surface-1/2/3` | #22272B / #262B2F / #2E3439 | #FBF8F1 / #FFF / #ECE5D6 |
| Texto | `--aud-text` / `-2` / `-muted` | #E4ECEE / #B3BDC1 / #8E999F | #1C2023 / #3A4247 / #525B60 |
| Acento (CTA) | `--aud-accent` + `--aud-on-accent` | #D0743C + #1C2023 | #A4501F + #FBF8F1 |
| Texto de acento | `--aud-accent-text` | #E08A55 | #94471B |
| Dictamen (texto) | `--aud-verified/partial/suspect` | #88B484 / #D9A441 / #E3806F | #3F6B3C / #7A5610 / #9C352B |
| Dictamen (relleno) | `--aud-verified-base` … | #6E9E6A / #D9A441 / #B5453A | igual |
| Foco / enlace | `--aud-focus`, `--aud-link` | #7CC6DE | #2A6C83 |

Todos los pares texto/fondo pasan **WCAG AA** (ver `brand/tokens/contrast.json`; el build falla si alguno baja de 4.5:1, o de 3:1 en elementos no textuales). Regla: los tonos base de dictamen (#6E9E6A, #D9A441, #B5453A) son para **rellenos y gráficos**. Para texto usa las variables semánticas.

Tipografía: `--aud-font-display` **Cinzel** (titulares, dictámenes, CTA, nombre rúnico; nunca párrafos) · `--aud-font-text` **Inter** (todo lo demás) · `--aud-font-mono` **JetBrains Mono** (hashes, IDs 0.0.x, timestamps, topics, montos).

## 3. Componentes (clases `.aud-*`)

| Necesito… | Usa | Notas |
|---|---|---|
| CTA «Auditar» | `button.aud-btn.aud-btn--primary` | Estados: `:hover`, `:active`, `:focus-visible`, `disabled`, `aria-busy="true"` + `span.aud-btn__spinner`. Secundario: `.aud-btn`; terciario: `.aud-btn--ghost`; tamaños `--sm/--lg/--icon`. |
| Pegar cuenta | `.aud-field` › `.aud-input-wrap` › `input.aud-input` | `inputmode="decimal"`, `aria-describedby` → hint + error; error con `aria-invalid="true"` y `.aud-error` (usa `hidden`). Valida con `isValidHederaId()` / `normalizeHederaId()` de `bindrune.js`. |
| Resultado | `article.aud-verdict[data-verdict=verified|partial|suspect]` | Título = texto oficial PRD; `.aud-verdict__scene` = Grabado/Grieta/Bonk. |
| Certificado | `article.aud-stone[data-verdict]` | Bindrune, nombre ENS, `.aud-split` (terceros vs vinculados con `role="img"` + `aria-label`), `dl.aud-stone__facts` con enlaces HashScan, hash con `.aud-copy`. |
| Evidencias | `.aud-table-wrap[tabindex=0][role=region]` › `table.aud-table` | `tr[data-flag=circular|linked]`; columnas `.tx` y `.num` en mono; chips de clase. |
| Etiquetas | `.aud-chip--verified|partial|suspect|copper|info` (+`--dot`) | Nunca solo color: siempre texto. |
| Avisos | `.aud-toasts` › `.aud-toast--success|warning|error` | `role="status"`; errores `role="alert"`. |
| Vacío / 404 | `.aud-empty`, `.aud-404` | Voz Bonk permitida. |
| Cargando | `.aud-ravens[role=status]` | «Huginn y Muninn leen el historial…» |
| Insignia README/ENS | `verdictBadge({verdict, pct, name})`, `mcpBadge()` de `badge.js` | Devuelven string SVG; ejemplos en `components/badges/`. |
| Avatar del agente | `bindrune('0.0.12345', {size, theme:'dark'|'light'|'mono', caption})` | Determinista. `bindruneDataUri()` para `<img>` / avatar ENS. |
| Animación del dictamen | `mountVerdictScene(el, v)` + `playVerdict(el, v, {sound})` de `bonk.js` | ~1 s; con `prefers-reduced-motion` muestra el estado final. Sonido **solo** con opt-in del usuario. |

Marcado de referencia copiable: `brand/components/components.html` (o el fragmento `brand/book/fragments/components-demo.html`).

URLs HashScan: `https://hashscan.io/{testnet|mainnet}/account/0.0.x`, `/transaction/{consensusTimestamp}`, `/topic/0.0.x`.

## 4. Voz

| Voz | Dónde | Reglas |
|---|---|---|
| **Skald** (formal) | Informes, piedra-certificado, docs, API/MCP, errores con dinero (x402), emails | Nunca bromea. Hechos, cifras, ventana temporal y enlace a la evidencia. Voz activa, frases cortas. |
| **Bonk** (guiño) | Microcopy, estados vacíos, 404, loaders, redes, animación del dictamen | Una línea. Mitología + humor seco. Celebra el método, no se ríe de nadie. |

Texto oficial de dictamen = PRD: **Verificado / Parcial / Sospechoso**. Grabado / Grieta / Bonk son nombres de escena (subtítulo, animación, redes). Catálogo listo para pegar: [`COPY.md`](COPY.md).

## 5. Ética del martillo (obligatorio)
1. El bonk es **ceremonia visual sobre evidencia**, nunca burla ni acusación. Describimos flujos («flujo circular», «ingresos vinculados»), no intenciones.
2. Prohibido «estafador», «fraude», «scam», «tramposo» en UI, certificados y redes.
3. Cuentas reales de terceros en marketing, redes, rankings públicos o demos: **solo con opt-in** del dueño. En demos usa cuentas propias o de testnet.
4. Sin evidencia enlazada (HashScan + HCS) no se muestra ni la escena Bonk ni la insignia Sospechoso.
5. Sonido desactivado por defecto; nunca autoplay.
6. Solo mitología nórdica y simbolismo jurídico generales. Nada de IP de Marvel (su Thor, su martillo, su logotipo o tipografía).

## 6. Checklist de runas y símbolos (antes de cada PR con assets)
- [ ] Solo runas permitidas: ᚠ Fehu (ingresos), ᚦ Thurisaz (dictamen/Thor), ᚨ Ansuz (certificado), ᛞ Dagaz (verificación), ᛁ Isa (cuenta marcada). En el bindrune además ᚱ Raido, ᛚ Laguz, ᛇ Eihwaz.
- [ ] **Nunca**: Othala (U+16DF), Tiwaz (U+16CF), Valknut. **Evitar**: Sowilo (U+16CB/U+16CA), Algiz (U+16C9) y su inversa (U+16E6).
- [ ] Nunca dos rayos juntos ni rayos en zigzag doble. Un solo rayo, relleno, asimétrico.
- [ ] Nada de esvásticas, «sol negro», cruces celtas en círculo, calaveras tipo SS, fraktur/blackletter.
- [ ] Ninguna runa como adorno sin significado.
- [ ] `LC_ALL=C.UTF-8 grep -rnP '[\x{16DF}\x{16CF}\x{16CB}\x{16CA}\x{16C9}\x{16E6}]' src/ brand/ docs/` no devuelve nada.
- [ ] `npm --prefix brand test` en verde (el bindrune nunca emite runas prohibidas ni pares espejo tipo Tiwaz/Algiz).

## 7. Accesibilidad (mínimos)
- Foco visible siempre (`:focus-visible` con anillo `--aud-focus`); objetivos táctiles ≥ 44 px.
- El dictamen nunca se comunica solo por color: título textual + icono + chip.
- Escenas animadas `aria-hidden`; el dictamen se anuncia con `role="status"` (lo hace `playVerdict`).
- `prefers-reduced-motion` respetado en tokens, componentes y escenas.
- IDs y hashes en mono, con botón «Copiar» y `title` con el valor completo.

## 8. Pantallas de producto (rediseño UX, ver `docs/UX-REVIEW.md`)
- **Idioma:** inglés por defecto, español como alternativa (selector EN | ES). Textos en `public/locales/{en,es}.json`; catálogo bilingüe en [`COPY.md`](COPY.md). Dictámenes en inglés: **Verified / Partial / Suspicious**.
- **Títulos funcionales primero:** «Audit report», «Certificate», «Verify a certificate», «Hall of Stones» (+ «Public audited agents»), «Methodology». Lo temático («Trial of the Thing», «rune stone», Grabado/Grieta/Bonk) va como eyebrow o subtítulo, nunca solo.
- **Respuesta primero:** dictamen + una frase (≤ 15 palabras) + máx. 4 cifras. El resto en vistas enlazables, drawers, modales y `<details>`.
- **Color de dictamen solo con significado:** el dictamen, la clase de cada flujo (tercero/vinculado/circular) y pass/fail de reglas. Rellenos de gráficos con contraste ≥ 3:1 (circular usa `--aud-suspect`, «sin historial» `--aud-granite-400`).
- **Momentos de marca:** escena del dictamen (solo en auditoría recién hecha o con «Replay»), circuito de retorno discontinuo y animado en el grafo («el martillo siempre vuelve»), cuervos en cargas, piedra agrietada en 404. Todo lo demás, sobrio.
- **Componentes de producto** (`public/css/product.css`, `public/js/ui.js`): cabecera con menú móvil, pestañas-ruta, KPI, checklist de reglas, barra apilada, medidor, gauge, tabla→tarjetas, chips de filtro, drawer/modal sobre `<dialog>` (bottom sheet en móvil), barra de acción fija, estados vacío/error/skeleton.
