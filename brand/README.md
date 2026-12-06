# Audithor · "Runic Saga" brand kit (+ Bonk)

> Facts are carved in stone. For those who pretend, the hammer falls.

An implementable brand kit: tokens, logos, runic icons, bindrune generator, vanilla components, verdict animations and a brand book. No runtime dependencies (plain HTML/CSS/JS).

## Preview
- **Brand book**: open `brand/index.html` with a double click (works over `file://`, no server; CSS/JS/SVG are inline). Fonts load from Google Fonts and fall back to Georgia / system-ui / ui-monospace offline. The only external resources are `logo/favicon.svg` and `logo/og-image.png`.
- **Component reference**: `brand/components/components.html`.
- With a server (optional): `npx serve brand` or `python3 -m http.server -d brand`.

## Commands (from `brand/`)
| Command | What it does |
|---|---|
| `npm run build` (`node scripts/build.mjs`) | Regenerates `tokens.css`, `contrast.json`, logos, icons, sprite, badges, `index.html` and `components/components.html`. Fails if any contrast pair misses AA. |
| `npm test` | Bindrune tests (determinism, uniqueness, forbidden runes, safe geometry). |
| `npm run png` | Rasterizes `og-image.png` and the PNG icons (Playwright). |
| `npm run check` | Playwright QA: desktop/mobile, light/dark, console, overflows, accessible names, reduced motion. Screenshots in `brand/.qa/` (ignored). |

## Tree
```
brand/
├── index.html                  ← brand book (GENERATED from book/)
├── package.json                ← exports + scripts
├── tokens/
│   ├── tokens.json             ← SINGLE SOURCE (color, type, space, radii, shadows, motion, z)
│   ├── tokens.css              ← --aud-* variables (GENERATED)
│   ├── tailwind.preset.cjs     ← Tailwind preset reading tokens.json
│   └── contrast.json           ← computed WCAG ratios (GENERATED)
├── logo/                       ← isotype, wordmark, h/v lockups × 4 variants, favicon, og-image (+ usage README)
├── runes/
│   ├── icons/*.svg             ← 15 icons (5 runes + 7 thematic + 3 verdict)
│   └── sprite.svg              ← <symbol id="aud-i-*">
├── bindrune/
│   ├── bindrune.js             ← deterministic generator (ES module, browser + Node)
│   └── bindrune.test.mjs
├── components/
│   ├── components.css          ← buttons, input, verdict, stone, table, chips, toasts, empty, 404, loader
│   ├── components.html         ← markup reference (GENERATED)
│   ├── badge.js                ← SVG badges (verdict, ENS, MCP)
│   └── badges/*.svg
├── motion/
│   ├── bonk.css                ← Engraved / Crack / Bonk scenes (~1 s, reduced motion)
│   └── bonk.js                 ← mount/play scenes + optional WebAudio sound
├── book/                       ← brand book sources (templates, components fragment, css/js)
└── scripts/                    ← build.mjs, render-png.cjs, check-book.cjs
```

Dev guide: [`docs/BRAND.md`](../docs/BRAND.md). Microcopy: [`docs/COPY.md`](../docs/COPY.md).

**Editing**: change `tokens/tokens.json`, `book/*` or the generators in `scripts/build.mjs`, then re-run the build. Don't hand-edit files marked GENERATED.
