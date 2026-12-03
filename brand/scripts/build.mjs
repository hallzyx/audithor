#!/usr/bin/env node
/**
 * Audithor · build del brand kit (sin dependencias).
 *   node brand/scripts/build.mjs
 * Genera desde tokens/tokens.json y los generadores:
 *   tokens/tokens.css · tokens/contrast.json · logo/*.svg · runes/icons/*.svg · runes/sprite.svg
 *   components/badges/*.svg · index.html y components/components.html (desde book/)
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verdictBadge, mcpBadge, renderBadge } from '../components/badge.js';
import { bindrune } from '../bindrune/bindrune.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const P = (...a) => join(ROOT, ...a);
const write = (rel, s) => { mkdirSync(dirname(P(rel)), { recursive: true }); writeFileSync(P(rel), s); };
const tokens = JSON.parse(readFileSync(P('tokens/tokens.json'), 'utf8'));

/* =============================================================== TOKENS */
function resolveRef(v) {
  if (typeof v !== 'string' || !v.startsWith('{')) return v;
  const path = v.slice(1, -1).split('.');
  let cur = tokens.color;
  for (const k of path) cur = cur?.[k];
  if (cur === undefined) throw new Error('Token sin resolver: ' + v);
  return cur;
}
const theme = (name) => Object.fromEntries(Object.entries(tokens.theme[name]).map(([k, v]) => [k, resolveRef(v)]));
const dark = theme('dark');
const light = theme('light');

function cssVars(obj, prefix) {
  return Object.entries(obj).map(([k, v]) => `  --aud-${prefix}${k}: ${v};`).join('\n');
}
function flatColor() {
  const out = [];
  for (const [fam, scale] of Object.entries(tokens.color)) {
    if (fam === 'verdict') {
      for (const [vk, vv] of Object.entries(scale)) for (const [k, v] of Object.entries(vv)) out.push(`  --aud-${vk}-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}: ${v};`);
    } else for (const [k, v] of Object.entries(scale)) out.push(`  --aud-${fam}-${k}: ${v};`);
  }
  return out.join('\n');
}
const f = tokens.font;
const css = `/* Audithor · Saga Rúnica — tokens CSS
 * GENERADO por brand/scripts/build.mjs desde tokens.json. No editar a mano.
 * Tema oscuro (granito) por defecto. Tema claro opcional: <html data-theme="light"> (pergamino/escarcha).
 * Fuentes: <link rel="stylesheet" href="${f.googleFontsUrl}">
 */
:root {
  color-scheme: dark;
  /* ---- paleta cruda */
${flatColor()}

  /* ---- semántica (tema oscuro) */
${cssVars(dark, '')}

  /* ---- tipografía */
  --aud-font-display: ${f.family.display};
  --aud-font-text: ${f.family.text};
  --aud-font-mono: ${f.family.mono};
${cssVars(f.weight, 'weight-')}
${cssVars(f.size, 'text-')}
${cssVars(f.lineHeight, 'leading-')}
${cssVars(f.letterSpacing, 'tracking-')}

  /* ---- espaciado, radios, sombras */
${cssVars(tokens.space, 'space-')}
${cssVars(tokens.radius, 'radius-')}
${cssVars(tokens.shadow, 'shadow-')}

  /* ---- motion */
${cssVars(tokens.motion.duration, 'duration-')}
${cssVars(tokens.motion.easing, 'ease-')}

  /* ---- z-index y layout */
${cssVars(tokens.z, 'z-')}
  --aud-max-width: ${tokens.layout.maxWidth};
  --aud-max-width-prose: ${tokens.layout.maxWidthProse};
  --aud-focus-ring-width: ${tokens.layout.focusRingWidth};
  --aud-focus-ring-offset: ${tokens.layout.focusRingOffset};
  --aud-focus-ring: 0 0 0 var(--aud-focus-ring-offset) var(--aud-bg), 0 0 0 calc(var(--aud-focus-ring-offset) + var(--aud-focus-ring-width)) var(--aud-focus);
}

[data-theme="light"] {
  color-scheme: light;
${cssVars(light, '')}
  --aud-shadow-1: 0 1px 2px rgba(28,32,35,0.12);
  --aud-shadow-2: 0 6px 18px rgba(28,32,35,0.12);
  --aud-shadow-3: 0 18px 40px rgba(28,32,35,0.18);
  --aud-shadow-carve: inset 0 2px 0 rgba(28,32,35,0.12), inset 0 -1px 0 rgba(255,255,255,0.6);
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --aud-duration-fast: 0.01ms;
    --aud-duration-base: 0.01ms;
    --aud-duration-slow: 0.01ms;
  }
}
`;
write('tokens/tokens.css', css);

/* ============================================================= CONTRAST */
const lum = (h) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const V = tokens.color.verdict;
const pairs = (t, name) => [
  ['Texto principal / fondo', t.text, t.bg, 4.5],
  ['Texto principal / superficie', t.text, t['surface-2'], 4.5],
  ['Texto secundario / superficie', t['text-2'], t['surface-2'], 4.5],
  ['Texto atenuado / fondo', t['text-muted'], t.bg, 4.5],
  ['Texto atenuado / superficie', t['text-muted'], t['surface-2'], 4.5],
  ['Acento (texto) / superficie', t['accent-text'], t['surface-2'], 4.5],
  ['Botón primario: texto / acento', t['on-accent'], t.accent, 4.5],
  ['Botón primario hover', t['on-accent'], t['accent-hover'], 4.5],
  ['Enlace / fondo', t.link, t.bg, 4.5],
  ['Verificado (texto) / superficie', t.verified, t['surface-2'], 4.5],
  ['Parcial (texto) / superficie', t.partial, t['surface-2'], 4.5],
  ['Sospechoso (texto) / superficie', t.suspect, t['surface-2'], 4.5],
  ['Verificado / tinte verificado', t.verified, t['verified-tint'], 4.5],
  ['Parcial / tinte parcial', t.partial, t['partial-tint'], 4.5],
  ['Sospechoso / tinte sospechoso', t.suspect, t['suspect-tint'], 4.5],
  ['Anillo de foco / fondo (no texto)', t.focus, t.bg, 3],
  ['Borde fuerte (input) / fondo (no texto)', t['border-strong'], t.bg, 3],
].map(([label, fg, bg, min]) => ({ theme: name, label, fg, bg, ratio: +ratio(fg, bg).toFixed(2), min, pass: ratio(fg, bg) >= min }));
const fills = [
  ['Insignia Verificado (texto sobre relleno)', V.verified.ink, V.verified.base, 4.5],
  ['Insignia Parcial (texto sobre relleno)', V.partial.ink, V.partial.base, 4.5],
  ['Insignia Sospechoso (texto sobre relleno)', V.suspect.ink, V.suspect.base, 4.5],
  ['Cobre base sobre granito (gráfico)', '#D0743C', '#1C2023', 3],
  ['Sospechoso base sobre granito (gráfico)', V.suspect.base, '#1C2023', 3],
].map(([label, fg, bg, min]) => ({ theme: 'relleno', label, fg, bg, ratio: +ratio(fg, bg).toFixed(2), min, pass: ratio(fg, bg) >= min }));
const contrast = [...pairs(dark, 'oscuro'), ...pairs(light, 'claro'), ...fills];
write('tokens/contrast.json', JSON.stringify(contrast, null, 2) + '\n');
const fails = contrast.filter((c) => !c.pass);

/* ================================================================ LOGOS */
const COLORS = {
  'on-dark': { ink: '#E4ECEE', acc: '#D0743C' },
  'on-light': { ink: '#1C2023', acc: '#A4501F' },
  'mono-on-dark': { ink: '#FFFFFF', acc: '#FFFFFF' },
  'mono-on-light': { ink: '#1C2023', acc: '#1C2023' },
};
const svgDoc = (vb, w, h, label, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${w}" height="${h}" role="img" aria-label="${label}"><title>${label}</title>${body}</svg>\n`;

/* Isotipo: piedra rúnica + Mjölnir con Thurisaz (ᚦ) tallada en la cabeza.
 * Caja útil: x 6..114, y 6..152 (108 x 146). Las incisiones usan máscara → funciona sobre cualquier fondo. */
const ISO_VB = '6 6 108 146';
function isoBody(ink, acc, id) {
  return (
    `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="160">` +
    `<rect width="120" height="160" fill="#fff"/>` +
    `<g stroke="#000" fill="none" stroke-linecap="square" stroke-linejoin="miter">` +
    `<path d="M51 55V83M51 59L67 69L51 79" stroke-width="4"/>` +
    `<path d="M53 100L67 94M53 109L67 103M53 118L67 112" stroke-width="3" stroke-linecap="butt"/>` +
    `</g></mask></defs>` +
    `<path d="M18 146L12 52Q60 -30 108 52L102 146Z" fill="none" stroke="${ink}" stroke-width="6" stroke-linejoin="miter"/>` +
    `<g mask="url(#${id})" fill="${ink}">` +
    `<path d="M32 50H88L96 58V80L88 88H32L24 80V58Z"/>` +
    `<rect x="53" y="88" width="14" height="32"/></g>` +
    `<path d="M54 120H66L70 124V132L66 136H54L50 132V124Z" fill="${acc}"/>`
  );
}
/* Wordmark rúnico AUDITHOR, solo trazos rectos (576 x 92). */
function wordmarkBody(ink) {
  const W = 56, G = 24;
  let x = 8; const parts = [];
  const pl = (pts) => `<polyline points="${pts.map(([a, b]) => `${a},${b}`).join(' ')}"/>`;
  for (const ch of 'AUDITHOR') {
    const o = x;
    if (ch === 'A') parts.push(pl([[o, 86], [o + 28, 6], [o + 56, 86]]), pl([[o + 14, 60], [o + 42, 48]]));
    if (ch === 'U') parts.push(pl([[o, 6], [o, 66], [o + 28, 86], [o + 56, 66], [o + 56, 6]]));
    if (ch === 'D') parts.push(pl([[o, 6], [o, 86]]), pl([[o, 6], [o + 56, 32], [o + 56, 60], [o, 86]]));
    if (ch === 'I') { parts.push(pl([[o, 6], [o, 86]])); x += G; continue; }
    if (ch === 'T') parts.push(pl([[o, 6], [o + 56, 6]]), pl([[o + 28, 6], [o + 28, 86]]));
    if (ch === 'H') parts.push(pl([[o, 6], [o, 86]]), pl([[o + 56, 6], [o + 56, 86]]), pl([[o, 34], [o + 56, 58]]));
    if (ch === 'O') parts.push(`<polygon points="${o + 28},6 ${o + 56},46 ${o + 28},86 ${o},46"/>`);
    if (ch === 'R') parts.push(pl([[o, 86], [o, 6], [o + 52, 26], [o, 46], [o + 56, 86]]));
    x += W + G;
  }
  return `<g fill="none" stroke="${ink}" stroke-width="9" stroke-linecap="square" stroke-linejoin="miter">${parts.join('')}</g>`;
}
const WM_W = 576, WM_H = 92;
const LOGO = {};
for (const [variant, { ink, acc }] of Object.entries(COLORS)) {
  const iso = svgDoc(ISO_VB, 108, 146, 'Audithor — isotipo: Mjölnir con la runa Thurisaz en una piedra rúnica', isoBody(ink, acc, `aud-iso-${variant}`));
  const wm = svgDoc(`0 0 ${WM_W} ${WM_H}`, 288, 46, 'AUDITHOR', wordmarkBody(ink));
  // Lockup horizontal: isotipo 146 de alto, wordmark a 62 de alto (escala 0.674), separación 30
  const s = 62 / WM_H, wmW = +(WM_W * s).toFixed(1), gap = 30;
  const hW = 108 + gap + wmW;
  const lockH = svgDoc(`0 0 ${hW} 146`, Math.round(hW / 2), 73, 'Audithor',
    `<g transform="translate(-6 -6)">${isoBody(ink, acc, `aud-lh-${variant}`)}</g>` +
    `<g transform="translate(${108 + gap} ${(146 - 62) / 2}) scale(${s.toFixed(4)})">${wordmarkBody(ink)}</g>`);
  // Lockup vertical: wordmark 250 de ancho bajo el isotipo
  const vs = 250 / WM_W, vH = 146 + 24 + WM_H * vs;
  const lockV = svgDoc(`0 0 250 ${vH.toFixed(1)}`, 125, Math.round(vH / 2), 'Audithor',
    `<g transform="translate(${(250 - 108) / 2 - 6} -6)">${isoBody(ink, acc, `aud-lv-${variant}`)}</g>` +
    `<g transform="translate(0 ${146 + 24}) scale(${vs.toFixed(4)})">${wordmarkBody(ink)}</g>`);
  write(`logo/audithor-isotipo-${variant}.svg`, iso);
  write(`logo/audithor-wordmark-${variant}.svg`, wm);
  write(`logo/audithor-lockup-h-${variant}.svg`, lockH);
  write(`logo/audithor-lockup-v-${variant}.svg`, lockV);
  LOGO[variant] = { iso, wm, lockH, lockV };
}
// Favicon (cuadrado, fondo propio → funciona en pestañas claras y oscuras)
const favicon = svgDoc('0 0 64 64', 64, 64, 'Audithor',
  `<defs><mask id="aud-fav" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64"><rect width="64" height="64" fill="#fff"/>` +
  `<path d="M27 15V35M27 18L39 25L27 32" stroke="#000" stroke-width="3" fill="none" stroke-linecap="square"/></mask></defs>` +
  `<rect width="64" height="64" rx="14" fill="#1C2023"/>` +
  `<g mask="url(#aud-fav)" fill="#E4ECEE"><path d="M16 12H48L54 18V32L48 38H16L10 32V18Z"/><rect x="27" y="38" width="10" height="13"/></g>` +
  `<path d="M26 51H38L40 53V57L38 59H26L24 57V53Z" fill="#D0743C"/>`);
write('logo/favicon.svg', favicon);

// OG image 1200x630 (las fuentes se cargan vía @import; el PNG se rasteriza con scripts/render-png.cjs)
const og = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" role="img" aria-label="Audithor — Los hechos se graban en piedra. A los que fingen, les cae el martillo.">
<title>Audithor — Los hechos se graban en piedra. A los que fingen, les cae el martillo.</title>
<style>@import url('${f.googleFontsUrl.replace(/&/g, '&amp;')}');.d{font-family:${f.family.display.replace(/'/g, '')};font-weight:700}.m{font-family:${f.family.mono.replace(/'/g, '')};font-weight:500}</style>
<defs><radialGradient id="og-g" cx="28%" cy="45%" r="70%"><stop offset="0" stop-color="#2A3035"/><stop offset="1" stop-color="#15181A"/></radialGradient></defs>
<rect width="1200" height="630" fill="url(#og-g)"/>
<g opacity=".08" stroke="#E4ECEE" stroke-width="10" fill="none" stroke-linecap="square">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => {
    const x = 40 + i * 100; const r = ['M0 0V90M0 22L30 4M0 46L30 28', 'M0 0V90M0 24L26 45L0 66', 'M0 0V90M0 4L30 22M0 28L30 46', 'M0 0V90M60 0V90M0 0L60 90M60 0L0 90'][i % 4];
    return `<path transform="translate(${x} 520)" d="${r}"/>`;
  }).join('')}</g>
<g transform="translate(92 120) scale(2.25)">${isoBody('#E4ECEE', '#D0743C', 'og-iso')}</g>
<g transform="translate(420 150) scale(1.08)">${wordmarkBody('#E4ECEE')}</g>
<text class="d" x="420" y="326" font-size="34" fill="#E4ECEE" letter-spacing="1">Los hechos se graban en piedra.</text>
<text class="d" x="420" y="380" font-size="30" fill="#E08A55" letter-spacing="1">A los que fingen, les cae el martillo.</text>
<text class="m" x="420" y="456" font-size="20" fill="#B3BDC1" letter-spacing="3">AUDITORÍA DE AGENTES DE IA · HEDERA · x402 · ENS</text>
<rect x="420" y="482" width="96" height="6" fill="#D0743C"/>
</svg>
`;
write('logo/og-image.svg', og);

/* ================================================================ ICONS */
// 24x24, trazo 2, currentColor, puntas cuadradas: estética de incisión.
const ICONS = {
  'runa-fehu': { t: 'Fehu ᚠ — ingresos', d: '<path d="M8 3V21M8 10L17 4.5M8 15.5L17 10"/>' },
  'runa-thurisaz': { t: 'Thurisaz ᚦ — dictamen', d: '<path d="M9 3V21M9 7.5L16.5 12L9 16.5"/>' },
  'runa-ansuz': { t: 'Ansuz ᚨ — certificado', d: '<path d="M8 3V21M8 4.5L17 10M8 10L17 15.5"/>' },
  'runa-dagaz': { t: 'Dagaz ᛞ — verificación', d: '<path d="M4 4V20M20 4V20M4 4L20 20M20 4L4 20"/>' },
  'runa-isa': { t: 'Isa ᛁ — cuenta marcada', d: '<path d="M12 3V21"/><path d="M6 6.5L8 8.5M18 6.5L16 8.5M6 17.5L8 15.5M18 17.5L16 15.5" stroke-width="1.5"/>' },
  martillo: { t: 'Martillo — juicio', d: '<path d="M6 3H18L21 6V10L18 13H6L3 10V6Z"/><path d="M12 13V19"/><path d="M10 19H14V22H10Z" fill="currentColor"/>' },
  piedra: { t: 'Piedra rúnica — certificado', d: '<path d="M6 21L5 9Q12 -1 19 9L18 21Z"/><path d="M11 9V17M11 10L14.5 12.5L11 15"/>' },
  cuervo: { t: 'Cuervo — lector del historial', d: '<path d="M23 8.5L19.5 6H16.5L13.5 9L10.5 11.5L5 14.5L1.5 18.5L6 17.5L9.5 18L14 16.5L17.5 13L18.8 10L20.2 9.3Z" stroke-width="1.75"/><path d="M10.5 18L10 21.5M14 16.5L14.5 21.5" stroke-width="1.75"/><path d="M18 7.7H18.1" stroke-width="2.2"/>' },
  pozo: { t: 'Pozo de Mímir — tema HCS', d: '<path d="M3 9H21M5 9V20H19V9M12 3V9M9 13H15M10 16.5H14"/>' },
  puente: { t: 'Bifröst — consulta MCP', d: '<path d="M2 19Q12 0 22 19M6 19Q12 8 18 19M2 19H22"/>' },
  balanza: { t: 'Balanza — terceros vs vinculados', d: '<path d="M12 3V20M8 20H16M4 7H20M4 7L2 13H7ZM20 7L17 13H22Z"/>' },
  hilo: { t: 'Hilo de las Nornas — historial', d: '<path d="M3 6C10 6 14 18 21 18M3 18C10 18 14 6 21 6M3 12H21"/>' },
  sello: { t: 'Sello — dictamen Grabado', d: '<path d="M8 3H16L21 8V16L16 21H8L3 16V8Z"/><path d="M8 12L11 15L16.5 9"/>' },
  grieta: { t: 'Grieta — dictamen Parcial', d: '<path d="M6 21L5 9Q12 -1 19 9L18 21Z"/><path d="M12.5 5.5L10.5 11L13.5 14L11.5 21"/>' },
  rayo: { t: 'Rayo — dictamen Bonk', d: '<path d="M14 2L5 14H11L9 22L19 9H13L15 2Z" fill="currentColor" stroke-linejoin="round"/>' },
};
const iconAttrs = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"';
const sym = [];
for (const [name, { t, d }] of Object.entries(ICONS)) {
  write(`runes/icons/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" ${iconAttrs} role="img" aria-label="${t}"><title>${t}</title>${d}</svg>\n`);
  sym.push(`<symbol id="aud-i-${name}" viewBox="0 0 24 24" ${iconAttrs}><title>${t}</title>${d}</symbol>`);
}
const sprite = `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">\n${sym.join('\n')}\n</svg>\n`;
write('runes/sprite.svg', sprite);

/* =============================================================== BADGES */
const badges = {
  'badge-verificado': verdictBadge({ verdict: 'verified', pct: 87 }),
  'badge-parcial': verdictBadge({ verdict: 'partial', pct: 54 }),
  'badge-sospechoso': verdictBadge({ verdict: 'suspect', pct: 12 }),
  'badge-ens': verdictBadge({ verdict: 'verified', pct: 87, name: 'tradebot.audithor.eth' }),
  'badge-mcp': mcpBadge(),
  'badge-sin-dictamen': renderBadge({ right: 'Sin dictamen', tone: 'pending' }),
};
for (const [k, v] of Object.entries(badges)) write(`components/badges/${k}.svg`, v + '\n');

/* ================================================================= BOOK */
const read = (rel) => readFileSync(P(rel), 'utf8');
function asClassic(rel, globalName) {
  const src = read(rel);
  const names = [...src.matchAll(/^export (?:async )?(?:function|const|class) (\w+)/gm)].map((m) => m[1]);
  const body = src.replace(/^import .*$/gm, '').replace(/^export /gm, '');
  return `<script>/* inline: ${rel} */\nwindow.${globalName} = (function(){\n${body}\nreturn { ${names.join(', ')} };\n})();\n</script>`;
}
const contrastRows = contrast.map((c) => `<tr><td>${c.theme}</td><td>${c.label}</td>` +
  `<td><span class="sw-mini" style="background:${c.fg}"></span><code>${c.fg}</code></td>` +
  `<td><span class="sw-mini" style="background:${c.bg}"></span><code>${c.bg}</code></td>` +
  `<td class="num"><strong>${c.ratio.toFixed(2)}:1</strong></td><td>${c.min === 3 ? 'AA no-texto (3:1)' : 'AA texto (4.5:1)'}</td>` +
  `<td><span class="aud-chip aud-chip--${c.pass ? 'verified' : 'suspect'}">${c.pass ? 'Pasa' : 'Falla'}</span></td></tr>`).join('\n');
const iconGrid = Object.entries(ICONS).map(([n, { t }]) =>
  `<figure class="icon-tile"><svg class="aud-icon" width="32" height="32" aria-hidden="true"><use href="#aud-i-${n}"/></svg><figcaption><code>${n}</code><span>${t.split(' — ')[1] || t}</span></figcaption></figure>`).join('\n');
const bindruneGallery = ['0.0.4519027', '0.0.98', '0.0.1234567', '0.0.800', '0.0.6021', '0.0.3141592']
  .map((id) => `<figure class="br-tile">${bindrune(id, { size: 96 })}<figcaption><code>${id}</code></figcaption></figure>`).join('\n');

const swatchGroups = [
  ['Granito (neutros)', Object.entries(tokens.color.granite).map(([k, v]) => [`granite-${k}`, v])],
  ['Escarcha, cobre y hielo', [...Object.entries(tokens.color.frost).map(([k, v]) => [`frost-${k}`, v]), ...Object.entries(tokens.color.copper).map(([k, v]) => [`copper-${k}`, v]), ...Object.entries(tokens.color.ice).map(([k, v]) => [`ice-${k}`, v])]],
  ['Dictámenes (base · texto en oscuro · texto en claro)', Object.entries(V).flatMap(([k, v]) => [[`${k}-base`, v.base], [`${k}-on-dark`, v.onDark], [`${k}-on-light`, v.onLight]])],
  ['Pergamino (modo claro)', Object.entries(tokens.color.parchment).map(([k, v]) => [`parchment-${k}`, v])],
];
const swatches = swatchGroups.map(([title, list]) => `<p class="bb-swatch-group">${title}</p>` + list.map(([name, hex]) => {
  const onDark = ratio(hex, '#1C2023'), onLight = ratio(hex, '#F4EFE4');
  const ink = ratio(hex, '#1C2023') >= ratio(hex, '#FFFFFF') ? '#1C2023' : '#FFFFFF';
  return `<figure class="bb-sw"><div class="bb-sw__chip" style="background:${hex};color:${ink}">Aa</div>` +
    `<figcaption><strong>${hex}</strong><code>--aud-${name}</code><span>granito ${onDark.toFixed(2)} · perg. ${onLight.toFixed(2)}</span></figcaption></figure>`;
}).join('')).join('\n');

function render(tpl) {
  return read(tpl)
    .replace(/<!-- @include (\S+) -->/g, (_, rel) => read(rel))
    .replace(/<!-- @inline-css (\S+) -->/g, (_, rel) => `<style>/* inline: ${rel} */\n${read(rel)}</style>`)
    .replace(/<!-- @inline-classic (\S+) (\w+) -->/g, (_, rel, g) => asClassic(rel, g))
    .replace(/<!-- @inline-script (\S+) -->/g, (_, rel) => `<script>/* inline: ${rel} */\n${read(rel)}</script>`)
    .replace(/<!-- @inline-svg (\S+) -->/g, (_, rel) => read(rel).trim())
    .replace('<!-- @sprite -->', () => sprite)
    .replace('<!-- @contrast-rows -->', () => contrastRows)
    .replace('<!-- @swatches -->', () => swatches)
    .replace('<!-- @icon-grid -->', () => iconGrid)
    .replace('<!-- @bindrune-gallery -->', () => bindruneGallery)
    .replace(/<!-- @badge (\S+) -->/g, (_, k) => badges[k])
    .replace(/@@FONTS_URL@@/g, f.googleFontsUrl.replace(/&/g, '&amp;'))
    .replace(/@@BUILD_DATE@@/g, new Date().toISOString().slice(0, 10))
    // IDs de máscara únicos por aparición (el mismo SVG se inserta varias veces)
    .replace(/id="(aud-(?:iso|lh|lv)-[\w-]+)"([\s\S]*?)url\(#\1\)/g, (() => { let n = 0; return (m, id, mid) => { n++; return `id="${id}-b${n}"${mid}url(#${id}-b${n})`; }; })());
}
write('index.html', render('book/book.html'));
write('components/components.html', render('book/components.html'));

console.log(`tokens.css ✓  logos ✓ (${Object.keys(COLORS).length * 4 + 2})  iconos ✓ (${Object.keys(ICONS).length})  badges ✓ (${Object.keys(badges).length})  index.html ✓`);
console.log(`contraste: ${contrast.length - fails.length}/${contrast.length} pares pasan AA`);
for (const c of fails) console.log(`  FALLA ${c.theme} · ${c.label}: ${c.ratio}:1 (${c.fg} / ${c.bg})`);
if (fails.length) process.exitCode = 1;
