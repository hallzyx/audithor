# Audithor logo — usage rules

Isotype: rune stone + geometric Mjölnir with the **ᚦ Thurisaz** rune carved in the head and a copper pommel. The `AUDITHOR` wordmark is drawn with straight strokes only. The incisions are SVG masks, so the logo works on any background.

| File | Use |
|---|---|
| `audithor-lockup-h-*.svg` | App header, README, slides (default) |
| `audithor-lockup-v-*.svg` | Covers, printed certificates, square spaces |
| `audithor-isotipo-*.svg` | Avatar, app icon, seals |
| `audithor-wordmark-*.svg` | When the isotype is already present nearby |
| `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `icon-512.png` | Tab, PWA, iOS |
| `og-image.svg/png` | Open Graph / Twitter card (1200×630) |

Variants: `on-dark` (frost + copper, on granite), `on-light` (granite + copper #A4501F, on parchment/white), `mono-on-dark` (white), `mono-on-light` (granite #1C2023).

## Clear space
**X = height of the hammer head** (≈ 26 % of the isotype height). Leave at least X free around the whole logo: no text, borders or other logos.

## Minimum size
- Isotype: 24 px tall (8 mm in print). Below that, use `favicon.svg`.
- Horizontal lockup: 120 px wide. Wordmark alone: 96 px. Vertical lockup: 80 px wide.

## Don't
Distort, rotate, add shadows or gradients, recolor outside the palette, change the hammer's rune, put the colored logo on low-contrast backgrounds (use the mono version), or add double bolts.

The SVGs are regenerated with `node brand/scripts/build.mjs`; the PNGs with `node brand/scripts/render-png.cjs`.
