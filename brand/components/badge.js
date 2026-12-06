/**
 * Audithor · "shield"-style badges for README, ENS and profiles.
 * Dependency-free ES module (browser and Node).
 *
 *   import { verdictBadge, mcpBadge, renderBadge } from './badge.js';
 *   verdictBadge({ verdict: 'verified', pct: 87, name: 'tradebot.audithor.eth' })
 */

const TONES = {
  verified: { bg: '#6E9E6A', fg: '#1C2023', label: 'Verified' },
  partial:  { bg: '#D9A441', fg: '#1C2023', label: 'Partial' },
  suspect:  { bg: '#B5453A', fg: '#FFFFFF', label: 'Suspicious' },
  pending:  { bg: '#4A5358', fg: '#E4ECEE', label: 'No verdict' },
  mcp:      { bg: '#7CC6DE', fg: '#1C2023', label: 'MCP' },
  copper:   { bg: '#D0743C', fg: '#1C2023', label: '' },
};

// Approximate width of Verdana 11px (shields.io standard) to compute boxes.
const W = { narrow: 4, normal: 7.7, wide: 11.2, space: 4.2, upper: 8.8 };
function textWidth(str) {
  let w = 0;
  for (const ch of str) {
    if (ch === ' ') w += W.space;
    else if ('il.,:;|!\'ı·'.includes(ch)) w += W.narrow;
    else if ('mwMW%@'.includes(ch)) w += W.wide;
    else if (ch === ch.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(ch)) w += W.upper;
    else w += W.normal;
  }
  return Math.ceil(w);
}
const esc = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);

// Minimal hammer (12x14) for the left side of the badge.
const HAMMER = (x, y, ink, acc) =>
  `<g transform="translate(${x} ${y})"><path d="M1.5 0h9l1.5 1.5v4L10.5 7h-9L0 5.5v-4z" fill="${ink}"/>` +
  `<rect x="4.75" y="7" width="2.5" height="5" fill="${ink}"/><rect x="4" y="12" width="4" height="2.4" fill="${acc}"/></g>`;

/**
 * Generic two-segment badge.
 * @param {{left?: string, right: string, tone?: keyof TONES, icon?: boolean, title?: string}} o
 */
export function renderBadge(o) {
  const tone = TONES[o.tone] || TONES.verified;
  const left = o.left ?? 'audithor';
  const icon = o.icon !== false;
  const h = 24;
  const lw = (icon ? 22 : 8) + textWidth(left) + 8;
  const rw = 10 + textWidth(o.right) + 10;
  const total = lw + rw;
  const title = esc(o.title || `${left}: ${o.right}`);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${h}" viewBox="0 0 ${total} ${h}" role="img" aria-label="${title}">` +
    `<title>${title}</title>` +
    `<path d="M4 0H${total}V${h - 4}L${total - 4} ${h}H0V4z" fill="#1C2023"/>` +
    `<path d="M${lw} 0H${total}V${h - 4}L${total - 4} ${h}H${lw}z" fill="${tone.bg}"/>` +
    (icon ? HAMMER(8, 5, '#E4ECEE', '#D0743C') : '') +
    `<g font-family="Verdana,'DejaVu Sans',Geneva,sans-serif" font-size="11" font-weight="700" text-rendering="geometricPrecision">` +
    `<text x="${icon ? 26 : 8}" y="16" fill="#E4ECEE" letter-spacing=".04em">${esc(left)}</text>` +
    `<text x="${lw + 10}" y="16" fill="${tone.fg}">${esc(o.right)}</text></g></svg>`
  );
}

/** Verdict badge for README/ENS. verdict: 'verified' | 'partial' | 'suspect' | 'pending'. */
export function verdictBadge({ verdict = 'verified', pct, name } = {}) {
  const tone = TONES[verdict] ? verdict : 'pending';
  const right = TONES[tone].label + (typeof pct === 'number' ? ` · ${Math.round(pct)} % third parties` : '');
  return renderBadge({ left: name || 'audithor', right, tone, title: `Audithor verdict${name ? ' for ' + name : ''}: ${right}` });
}

/** MCP query badge (for buyer agents). */
export function mcpBadge({ text = 'check before you pay' } = {}) {
  return renderBadge({ left: 'audithor', right: `MCP · ${text}`, tone: 'mcp', title: `Audithor: ${text}` });
}
