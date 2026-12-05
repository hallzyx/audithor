// Gráficos SVG propios (sin librerías): barra apilada, medidor de puntaje, concentración y serie temporal.
// Cada gráfico lleva role="img" + aria-label con la misma información en texto.
import { el } from './common.js';
import { t, fmtPct, fmtNum, fmtDate } from './i18n.js';

const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...kids) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) n.setAttribute(k, String(v));
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return n;
}

export const CLASSES = ['third', 'linked', 'circular', 'unverified', 'unanalyzed'];

/** Reparto de ingresos por clase: terceros / vinculados / circulares / evidencia insuficiente. */
export function splitBar(m, { legend = true } = {}) {
  const parts = [
    ['third', m.pct.third],
    ['linked', m.pct.linkedOnly ?? Math.max(0, m.pct.linked - m.pct.circular)],
    ['circular', m.pct.circular],
    ['unverified', m.pct.insufficient],
  ].filter(([, v]) => v > 0);
  const label = parts.map(([k, v]) => `${t(`class.${k}`)} ${fmtPct(v)}`).join(', ');
  return el(
    'div',
    { class: 'split' },
    el('div', { class: 'split__bar', role: 'img', 'aria-label': t('charts.splitLabel', { parts: label }) }, parts.map(([k, v]) => el('span', { class: `split__seg c-${k}`, style: `flex-basis:${v}%` }))),
    legend ? el('ul', { class: 'legend', 'aria-hidden': 'true' }, parts.map(([k, v]) => el('li', {}, el('i', { class: `key c-${k}` }), t(`class.${k}`), ' ', el('strong', {}, fmtPct(v))))) : null,
  );
}

/** Medidor semicircular de puntaje 0-100. */
export function scoreGauge(score, code) {
  const r = 34;
  const len = Math.PI * r;
  const v = Math.max(0, Math.min(100, score ?? 0));
  return svg(
    'svg',
    { class: `gauge v-${code}`, viewBox: '0 0 84 50', role: 'img', 'aria-label': t('charts.scoreLabel', { score: score ?? '—' }) },
    svg('path', { d: 'M8 44 A34 34 0 0 1 76 44', class: 'gauge__track', 'stroke-dasharray': `${len}` }),
    svg('path', { d: 'M8 44 A34 34 0 0 1 76 44', class: 'gauge__fill', 'stroke-dasharray': `${(len * v) / 100} ${len}` }),
  );
}

/** Barra horizontal con marcador de umbral (concentración del mayor cliente, reglas). */
export function meter(pct, limit, { bad = false, label } = {}) {
  return el(
    'div',
    { class: `meter ${bad ? 'is-bad' : ''}`, role: 'img', 'aria-label': label },
    el('span', { class: 'meter__fill', style: `width:${Math.max(0, Math.min(100, pct))}%` }),
    limit != null ? el('span', { class: 'meter__limit', style: `left:${limit}%` }) : null,
  );
}

/** Ingresos en el tiempo (barras semanales apiladas por clase). Usa las filas de ingresos del informe. */
export function incomeTimeline(r) {
  const rows = r.incomeTransactions.filter((x) => x.asset === r.metrics.primaryAsset.symbol);
  const from = Date.parse(r.window.from);
  const to = Date.parse(r.window.to);
  const WEEK = 7 * 864e5;
  const n = Math.max(1, Math.ceil((to - from) / WEEK));
  const buckets = Array.from({ length: n }, () => Object.fromEntries(CLASSES.map((c) => [c, 0])));
  for (const x of rows) {
    const i = Math.min(n - 1, Math.max(0, Math.floor((Number(x.consensusTimestamp) * 1000 - from) / WEEK)));
    buckets[i][x.class] += x.amount;
  }
  const totals = buckets.map((b) => CLASSES.reduce((s, c) => s + b[c], 0));
  const max = Math.max(...totals, 1e-12);
  const W = 100;
  const H = 40;
  const bw = W / n;
  const g = svg('g');
  buckets.forEach((b, i) => {
    let y = H;
    for (const c of CLASSES) {
      if (!b[c]) continue;
      const h = Math.max(1.2, (b[c] / max) * (H - 2));
      y -= h;
      g.append(svg('rect', { x: (i * bw + bw * 0.15).toFixed(2), y: y.toFixed(2), width: (bw * 0.7).toFixed(2), height: h.toFixed(2), class: `f-${c}` }));
    }
  });
  const active = totals.filter((v) => v > 0).length;
  const peak = totals.indexOf(Math.max(...totals));
  const sym = r.metrics.primaryAsset.symbol;
  const label = t('charts.timelineLabel', { weeks: n, active, peak: fmtDate(new Date(from + peak * WEEK).toISOString()), amount: `${fmtNum(totals[peak], 4)} ${sym}` });
  return el(
    'figure',
    { class: 'timeline' },
    svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': label }, svg('line', { x1: 0, x2: W, y1: H - 0.25, y2: H - 0.25, class: 'timeline__axis' }), g),
    el('figcaption', { class: 'timeline__axis-labels', 'aria-hidden': 'true' }, el('span', {}, fmtDate(r.window.from, { month: 'short', day: 'numeric' })), el('span', {}, fmtDate(r.window.to, { month: 'short', day: 'numeric' }))),
  );
}
