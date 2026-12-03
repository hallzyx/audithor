# Logo de Audithor — reglas de uso

Isotipo: piedra rúnica + Mjölnir geométrico con la runa **ᚦ Thurisaz** tallada en la cabeza y pomo de cobre. Wordmark `AUDITHOR` dibujado solo con trazos rectos. Las incisiones son máscaras SVG, así que el logo funciona sobre cualquier fondo.

| Archivo | Uso |
|---|---|
| `audithor-lockup-h-*.svg` | Cabecera de la app, README, slides (por defecto) |
| `audithor-lockup-v-*.svg` | Portadas, certificados impresos, espacios cuadrados |
| `audithor-isotipo-*.svg` | Avatar, app icon, sellos |
| `audithor-wordmark-*.svg` | Cuando el isotipo ya está presente cerca |
| `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `icon-512.png` | Pestaña, PWA, iOS |
| `og-image.svg/png` | Open Graph / Twitter card (1200×630) |

Variantes: `on-dark` (escarcha + cobre, sobre granito), `on-light` (granito + cobre #A4501F, sobre pergamino/blanco), `mono-on-dark` (blanco), `mono-on-light` (granito #1C2023).

## Área de respeto
**X = altura de la cabeza del martillo** (≈ 26 % de la altura del isotipo). Deja al menos X libre alrededor de todo el logo: sin texto, bordes ni otros logos.

## Tamaño mínimo
- Isotipo: 24 px de alto (8 mm impreso). Por debajo, usa `favicon.svg`.
- Lockup horizontal: 120 px de ancho. Wordmark solo: 96 px. Lockup vertical: 80 px de ancho.

## No hacer
Deformar, rotar, añadir sombras o degradados, recolorear fuera de la paleta, cambiar la runa del martillo, poner el logo de color sobre fondos de bajo contraste (usa la versión mono), ni añadir rayos dobles.

Los SVG se regeneran con `node brand/scripts/build.mjs`; los PNG con `node brand/scripts/render-png.cjs`.
