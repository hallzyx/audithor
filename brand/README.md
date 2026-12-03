# Audithor · Brand kit «Saga Rúnica» (+ Bonk)

> Los hechos se graban en piedra. A los que fingen, les cae el martillo.

Kit de marca implementable: tokens, logos, iconos rúnicos, generador de bindrune, componentes vanilla, animaciones de dictamen y brand book. Sin dependencias en tiempo de ejecución (HTML/CSS/JS plano).

## Previsualizar
- **Brand book**: abre `brand/index.html` con doble clic (funciona con `file://`, sin servidor; CSS/JS/SVG van inline). Las fuentes se cargan de Google Fonts y caen a Georgia / system-ui / ui-monospace sin conexión. Los únicos recursos externos son `logo/favicon.svg` y `logo/og-image.png`.
- **Referencia de componentes**: `brand/components/components.html`.
- Con servidor (opcional): `npx serve brand` o `python3 -m http.server -d brand`.

## Comandos (desde `brand/`)
| Comando | Qué hace |
|---|---|
| `npm run build` (`node scripts/build.mjs`) | Regenera `tokens.css`, `contrast.json`, logos, iconos, sprite, badges, `index.html` y `components/components.html`. Falla si algún par de contraste no pasa AA. |
| `npm test` | Tests del bindrune (determinismo, unicidad, runas prohibidas, geometría segura). |
| `npm run png` | Rasteriza `og-image.png` y los iconos PNG (Playwright). |
| `npm run check` | QA con Playwright: escritorio/móvil, claro/oscuro, consola, desbordes, nombres accesibles, reduced motion. Capturas en `brand/.qa/` (ignorado). |

## Árbol
```
brand/
├── index.html                  ← brand book (GENERADO desde book/)
├── package.json                ← exports + scripts
├── tokens/
│   ├── tokens.json             ← FUENTE ÚNICA (color, tipo, espacio, radios, sombras, motion, z)
│   ├── tokens.css              ← variables --aud-* (GENERADO)
│   ├── tailwind.preset.cjs     ← preset Tailwind que lee tokens.json
│   └── contrast.json           ← ratios WCAG calculados (GENERADO)
├── logo/                       ← isotipo, wordmark, lockups h/v × 4 variantes, favicon, og-image (+ README de uso)
├── runes/
│   ├── icons/*.svg             ← 15 iconos (5 runas + 7 temáticos + 3 de dictamen)
│   └── sprite.svg              ← <symbol id="aud-i-*">
├── bindrune/
│   ├── bindrune.js             ← generador determinista (ES module, navegador + Node)
│   └── bindrune.test.mjs
├── components/
│   ├── components.css          ← botones, input, dictamen, piedra, tabla, chips, toasts, vacío, 404, loader
│   ├── components.html         ← referencia de marcado (GENERADO)
│   ├── badge.js                ← insignias SVG (dictamen, ENS, MCP)
│   └── badges/*.svg
├── motion/
│   ├── bonk.css                ← escenas Grabado / Grieta / Bonk (~1 s, reduced motion)
│   └── bonk.js                 ← montar/reproducir escenas + sonido WebAudio opcional
├── book/                       ← fuentes del brand book (plantillas, fragmento de componentes, css/js)
└── scripts/                    ← build.mjs, render-png.cjs, check-book.cjs
```

Guía para devs: [`docs/BRAND.md`](../docs/BRAND.md). Microcopy: [`docs/COPY.md`](../docs/COPY.md).

**Editar**: cambia `tokens/tokens.json`, `book/*` o los generadores en `scripts/build.mjs`, y vuelve a ejecutar el build. No edites a mano los archivos marcados como GENERADO.
