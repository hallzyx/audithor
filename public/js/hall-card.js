import { el, fmtPct, fmtDate, VERDICT, icon } from './common.js';
import { bindrune } from '/brand/bindrune/bindrune.js';

export function hallCard(s, rank) {
  const v = VERDICT[s.verdict] || VERDICT.none;
  const rune = el('div', { class: 'rune', 'aria-hidden': 'true' });
  rune.innerHTML = bindrune(s.account, { size: 64, theme: 'dark', caption: false }); // SVG generado localmente a partir de un ID validado
  return el(
    'li',
    { class: 'hall-card', 'data-verdict': s.verdict },
    rune,
    el(
      'div',
      {},
      rank ? el('span', { class: 'rank' }, `#${rank}`) : null,
      el('div', {}, el('a', { class: 'aud-link', href: `/informe/${s.hash}` }, s.account)),
      el('p', {}, el('span', { class: `aud-chip ${v.chip ? `aud-chip--${v.chip}` : ''}` }, v.label), ' ', s.verdict === 'none' ? 'sin ingresos' : `${fmtPct(s.thirdPct)} terceros`),
      el('p', {}, `${fmtDate(s.generatedAt)} · ${s.cert?.status === 'published' ? `HCS #${s.cert.sequence}` : 'HCS pendiente'}`),
    ),
  );
}

export function emptyHall() {
  return el(
    'div',
    { class: 'aud-empty' },
    el('div', { class: 'aud-empty__art', 'aria-hidden': 'true' }, icon('piedra')),
    el('h3', { class: 'aud-empty__title' }, 'El Salón de Piedras está vacío'),
    el('p', { class: 'aud-empty__text' }, 'Aún no hay piedras grabadas. La primera puede ser la tuya.'),
    el('a', { class: 'aud-btn aud-btn--primary aud-btn--sm', href: '/#audit-form' }, 'Auditar un agente'),
  );
}
