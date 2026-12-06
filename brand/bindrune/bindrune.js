/**
 * Audithor · Bindrune per agent
 * ------------------------------------------------------------------
 * Genera un avatar SVG determinista a partir de un ID de cuenta Hedera
 * (shard.realm.num, p. ej. "0.0.12345"). Sin dependencias; funciona en
 * navegador y en Node (ES module).
 *
 *   import { bindrune } from './bindrune.js';
 *   const svg = bindrune('0.0.12345');               // string SVG
 *   const svgLight = bindrune('0.0.12345', { theme: 'light', size: 64 });
 *
 * Symbolic-safety rules (verified by the tests):
 *  - Only ALLOWED_RUNES are used. Never Othala, Tiwaz, Sowilo or Algiz.
 *  - Strokes on the left and right of the pentagram (stave) are anchored
 *    on grids offset by 8 units, so mirror pairs that
 *    lean como Tiwaz (↑), Algiz o Algiz invertida.
 *  - No diamonds (avoids Othala/Ingwaz) or double zigzags are drawn.
 */

/** Runes allowed in the brand (Elder Futhark) and their meaning in Audithor. */
export const ALLOWED_RUNES = Object.freeze({
  fehu:     { char: 'ᚠ', meaning: 'Income' },
  thurisaz: { char: 'ᚦ', meaning: 'Verdict / Thor' },
  ansuz:    { char: 'ᚨ', meaning: 'Certificate / message' },
  raido:    { char: 'ᚱ', meaning: 'Path / transaction history' },
  dagaz:    { char: 'ᛞ', meaning: 'Verification' },
  isa:      { char: 'ᛁ', meaning: 'Flagged / frozen account (and base pentagram)' },
  laguz:    { char: 'ᛚ', meaning: 'Flow' },
  eihwaz:   { char: 'ᛇ', meaning: 'Resilience' },
});

/** Forbidden runes and symbols (extremist appropriation). They must never appear.
 *  Stored as \u escapes so the glyph does not exist in any file of the repo. */
export const FORBIDDEN_RUNES = Object.freeze({
  othala:        { char: '\u16DF', reason: 'Forbidden: used by extremist groups.' },
  tiwaz:         { char: '\u16CF', reason: 'Forbidden: used by extremist groups.' },
  sowilo:        { char: '\u16CB', reason: 'Avoid: the double Sowilo is an extremist symbol.' },
  sowiloAlt:     { char: '\u16CA', reason: 'Evitar: variante de Sowilo.' },
  algiz:         { char: '\u16C9', reason: 'Evitar: apropiada como "runa de vida".' },
  algizInverted: { char: '\u16E6', reason: 'Evitar: apropiada como "runa de muerte".' },
  valknut:       { char: '', reason: 'Forbidden: symbol appropriated by extremists.' },
});

const ID_RE = /^(\d{1,10})\.(\d{1,10})\.(\d{1,19})(?:-[a-z]{5})?$/i;

/** Normalizes a Hedera ID ("0.0.123", "0.0.123-abcde", with spaces) or returns null. */
export function normalizeHederaId(input) {
  if (typeof input !== 'string') return null;
  const m = input.trim().match(ID_RE);
  if (!m) return null;
  return [m[1], m[2], m[3]].map((n) => String(BigInt(n))).join('.');
}

export function isValidHederaId(input) {
  return normalizeHederaId(input) !== null;
}

/* ------------------------------------------------------------------ hash */
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* -------------------------------------------------------------- geometry */
// Lienzo 120 x 150. Pentagrama (stave) vertical en x = 60, de y = 32 a y = 108.
const SX = 60;
const STAVE_TOP = 32;
const STAVE_BOTTOM = 108;
const RIGHT_SLOTS = [40, 56, 72, 88];   // anclajes lado derecho
const LEFT_SLOTS = [48, 64, 80];        // anclajes lado izquierdo (desfasados +8)
const ARM = 22;                         // horizontal length of the branches
const RISE = 14;                        // vertical drop/rise of the branches

/**
 * Cada componente devuelve segmentos [x1,y1,x2,y2] relativos al lado (dx = ±1)
 * and the anchor y. All segments touching the pentagram start at x = SX.
 */
const COMPONENTS = {
  // ᚠ two branches rising outward
  fehu: (dx, y) => [
    [SX, y, SX + dx * ARM, y - RISE],
    [SX, y + 16, SX + dx * ARM, y + 16 - RISE],
  ],
  // ᚨ two branches dropping outward
  ansuz: (dx, y) => [
    [SX, y, SX + dx * ARM, y + RISE],
    [SX, y + 16, SX + dx * ARM, y + 16 + RISE],
  ],
  // ᚦ espina
  thurisaz: (dx, y) => [
    [SX, y, SX + dx * 18, y + 8],
    [SX, y + 16, SX + dx * 18, y + 8],
  ],
  // ᚱ cuenco + pierna
  raido: (dx, y) => [
    [SX, y, SX + dx * 16, y + 8],
    [SX, y + 16, SX + dx * 16, y + 8],
    [SX, y + 16, SX + dx * ARM, y + 16 + RISE],
  ],
};
// The right side admits everything; the left only components without long
// descending branches, so an arrow (Tiwaz) or an inverted Algiz never forms.
const RIGHT_SET = ['fehu', 'ansuz', 'thurisaz', 'raido'];
const LEFT_SET = ['fehu', 'thurisaz'];
const CAPS = ['none', 'laguz', 'eihwaz'];
const CAP_SEGMENTS = {
  none: () => [],
  // ᛚ rama superior derecha
  laguz: () => [[SX, STAVE_TOP, SX + 18, STAVE_TOP + 12]],
  // ᛇ gancho superior derecho + gancho inferior izquierdo
  eihwaz: () => [
    [SX, STAVE_TOP, SX + 16, STAVE_TOP + 10],
    [SX, STAVE_BOTTOM, SX - 16, STAVE_BOTTOM - 10],
  ],
};

function pick(rand, arr) {
  return arr[Math.floor(rand() * arr.length)];
}

/**
 * Returns the deterministic specification (no SVG): runes, positions,
 * segments and band notches. Useful for tests and other outputs.
 */
export function bindruneSpec(input) {
  const id = normalizeHederaId(input);
  if (!id) throw new TypeError(`Invalid Hedera ID: ${JSON.stringify(input)} (expected format 0.0.12345)`);
  const rand = mulberry32(fnv1a('audithor:bindrune:' + id));

  const parts = [];
  // Lado derecho: 1 o 2 componentes
  const twoRight = rand() < 0.5;
  if (twoRight) {
    const a = pick(rand, RIGHT_SET);
    const b = pick(rand, RIGHT_SET.filter((r) => r !== a));
    parts.push({ rune: a, side: 'right', slot: 0 }, { rune: b, side: 'right', slot: 2 });
  } else {
    parts.push({ rune: pick(rand, RIGHT_SET), side: 'right', slot: Math.floor(rand() * 3) });
  }
  // Left side: 0 or 1 component, of a type not used on the right
  const used = new Set(parts.map((p) => p.rune));
  const leftOptions = LEFT_SET.filter((r) => !used.has(r));
  if (leftOptions.length && rand() < 0.7) {
    parts.push({ rune: pick(rand, leftOptions), side: 'left', slot: Math.floor(rand() * 3) });
  }
  const cap = pick(rand, CAPS);

  const segments = [[SX, STAVE_TOP, SX, STAVE_BOTTOM]]; // ᛁ pentagrama base
  for (const p of parts) {
    const dx = p.side === 'right' ? 1 : -1;
    const y = p.side === 'right' ? RIGHT_SLOTS[p.slot] : LEFT_SLOTS[p.slot];
    segments.push(...COMPONENTS[p.rune](dx, y));
  }
  segments.push(...CAP_SEGMENTS[cap]());

  // Inscription band: 18 notches (short/long) derived from a second hash
  const bandHash = fnv1a('audithor:band:' + id);
  const band2 = fnv1a(id + ':band2');
  const notches = [];
  for (let i = 0; i < 18; i++) {
    const bit = i < 16 ? (bandHash >>> (i * 2)) & 1 : (band2 >>> i) & 1;
    notches.push(bit ? 'long' : 'short');
  }

  const runes = ['isa', ...parts.map((p) => p.rune)];
  if (cap !== 'none') runes.push(cap);
  return { id, parts, cap, runes, segments, notches };
}

const THEMES = {
  dark:  { stone: '#262B2F', edge: '#D0743C', rune: '#E4ECEE', band: '#8E999F', caption: '#B3BDC1' },
  light: { stone: '#FBF8F1', edge: '#A4501F', rune: '#1C2023', band: '#857D6C', caption: '#3A4247' },
  mono:  { stone: 'none', edge: 'currentColor', rune: 'currentColor', band: 'currentColor', caption: 'currentColor' },
};

const r1 = (n) => Math.round(n * 10) / 10;

/**
 * Renders the bindrune as an SVG string.
 * @param {string} input ID Hedera "0.0.x"
 * @param {{size?: number, theme?: 'dark'|'light'|'mono', caption?: boolean, title?: string}} [opts]
 */
export function bindrune(input, opts = {}) {
  const spec = bindruneSpec(input);
  const { size = 120, theme = 'dark', caption = true } = opts;
  const t = THEMES[theme] || THEMES.dark;
  const h = Math.round((size * 150) / 120);
  const title = escapeXml(opts.title || `Bindrune of account ${spec.id}`);

  const lines = spec.segments
    .map(([x1, y1, x2, y2]) => `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}"/>`)
    .join('');
  const bandX0 = 24;
  const step = 72 / 17;
  const notches = spec.notches
    .map((n, i) => {
      const x = r1(bandX0 + i * step);
      return `<line x1="${x}" y1="116" x2="${x}" y2="${n === 'long' ? 124 : 120}"/>`;
    })
    .join('');
  const cap = caption
    ? `<text x="60" y="139" text-anchor="middle" font-family="'JetBrains Mono',ui-monospace,monospace" font-size="10" font-weight="500" fill="${t.caption}">${spec.id}</text>`
    : '';

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 150" width="${size}" height="${h}" role="img" aria-label="${title}" data-hedera-id="${spec.id}" data-runes="${spec.runes.join(' ')}">` +
    `<title>${title}</title>` +
    `<path d="M18 146 L12 52 Q60 -30 108 52 L102 146 Z" fill="${t.stone}" stroke="${t.edge}" stroke-width="4" stroke-linejoin="round"/>` +
    `<g stroke="${t.rune}" stroke-width="6" stroke-linecap="square" stroke-linejoin="miter" fill="none">${lines}</g>` +
    `<g stroke="${t.band}" stroke-width="2" stroke-linecap="butt">${notches}</g>` +
    cap +
    `</svg>`
  );
}

/** Data URI ready for <img src> or the ENS avatar. */
export function bindruneDataUri(input, opts) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(bindrune(input, opts));
}

function escapeXml(s) {
  return String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);
}

/* Geometric constants exposed for the tests. */
export const GEOMETRY = Object.freeze({ SX, STAVE_TOP, STAVE_BOTTOM, RIGHT_SLOTS, LEFT_SLOTS });
