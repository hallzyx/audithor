// Salón de Piedras: lista escaneable con búsqueda y filtro por dictamen. Filas → informe.
import { $, el, icon, t, initShell, onLang, api, apiErrorText, stateBlock } from './ui.js';
import { fmtPct, fmtDate, fmtNum } from './i18n.js';
import { VERDICT_META, verdictLabel } from './report-text.js';
import { bindrune } from '/brand/bindrune/bindrune.js';

const box = $('#hall');
let stones = null;
let failure = null;
const st = { v: 'all', q: '' };

(async () => {
  await initShell();
  onLang(render);
  const res = await api('/api/hall');
  if (res.ok) stones = res.data.stones || [];
  else failure = res;
  render();
})();

function render() {
  if (failure) return box.replaceChildren(stateBlock({ level: 'h2', art: 'grieta', title: apiErrorText(failure).title, text: apiErrorText(failure).msg, actions: [el('button', { type: 'button', class: 'aud-btn aud-btn--primary', onclick: () => location.reload() }, t('common.retry'))] }));
  if (!stones) return;
  if (!stones.length) return box.replaceChildren(stateBlock({ level: 'h2', art: 'piedra', title: t('hall.emptyTitle'), text: t('hall.emptyText'), actions: [el('a', { class: 'aud-btn aud-btn--primary', href: '/#audit-form' }, t('common.auditAgent'))] }));
  const counts = stones.reduce((a, s) => ((a[s.verdict] = (a[s.verdict] || 0) + 1), a), {});
  const list = el('ol', { class: 'stones' });
  const status = el('p', { class: 'ev-status', role: 'status' });
  const draw = () => {
    const q = st.q.trim().toLowerCase();
    const rows = stones.map((s, i) => [s, i + 1]).filter(([s]) => (st.v === 'all' || s.verdict === st.v) && (!q || s.account.includes(q)));
    list.replaceChildren(...rows.map(([s, rank]) => row(s, rank)));
    status.textContent = t('hall.count', { count: rows.length, n: fmtNum(rows.length, 0) });
    if (!rows.length) list.append(el('li', {}, el('div', { class: 'state state--inline' }, el('p', { class: 'state__title' }, t('hall.noMatch')), el('p', { class: 'state__text' }, t('hall.noMatchText')))));
  };
  const search = el('input', { class: 'aud-input', type: 'search', id: 'hall-q', placeholder: '0.0.12345', autocomplete: 'off', spellcheck: 'false', inputmode: 'decimal', value: st.q });
  search.addEventListener('input', () => ((st.q = search.value), draw()));
  const chips = el('div', { class: 'chips', role: 'group', 'aria-label': t('hall.filter') });
  for (const k of ['all', 'verified', 'partial', 'suspect', 'none'].filter((k) => k === 'all' || counts[k])) {
    const b = el('button', { type: 'button', class: 'chip-btn', 'aria-pressed': String(st.v === k) }, k === 'all' ? t('evidence.all') : verdictLabel(k), el('span', { class: 'chip-btn__n' }, fmtNum(k === 'all' ? stones.length : counts[k], 0)));
    b.addEventListener('click', () => {
      st.v = k;
      for (const x of chips.children) x.setAttribute('aria-pressed', String(x === b));
      draw();
    });
    chips.append(b);
  }
  box.replaceChildren(el('div', { class: 'hall-tools' }, chips, el('div', { class: 'toolbar__field' }, el('label', { class: 'aud-label', for: 'hall-q' }, t('hall.search')), search)), status, list);
  draw();
}

function row(s, rank) {
  const meta = VERDICT_META[s.verdict] || VERDICT_META.none;
  const rune = el('div', { class: 'stone-row__rune', 'aria-hidden': 'true' });
  rune.innerHTML = bindrune(s.account, { size: 48, theme: 'dark', caption: false }); // SVG local a partir de un ID validado
  const third = s.verdict === 'none' ? null : s.thirdPct;
  return el(
    'li',
    { class: 'stone-row' },
    el('span', { class: 'stone-row__rank' }, `#${rank}`),
    rune,
    el(
      'div',
      { class: 'stone-row__main' },
      el('a', { class: 'stone-row__acc', href: `/report/${s.hash}` }, s.account, el('span', { class: 'aud-visually-hidden' }, ` · ${verdictLabel(s.verdict)}`)),
      el(
        'div',
        { style: 'display:flex;flex-wrap:wrap;gap:var(--aud-space-2) var(--aud-space-3);align-items:center' },
        el('span', { class: `aud-chip ${meta.chip ? `aud-chip--${meta.chip}` : ''}` }, icon(meta.icon), verdictLabel(s.verdict)),
        third === null
          ? el('span', { class: 'aud-muted small' }, t('hall.noIncome'))
          : el('span', { class: 'stone-row__bar' }, el('span', { class: 'split__bar', role: 'img', 'aria-label': t('hall.thirdAria', { pct: fmtPct(third) }) }, el('span', { class: 'split__seg c-third', style: `flex-basis:${third}%` })), el('span', {}, t('hall.third', { pct: fmtPct(third) }))),
      ),
    ),
    el(
      'div',
      { class: 'stone-row__side' },
      s.score == null ? null : el('span', { class: 'stone-row__score', 'aria-label': t('charts.scoreLabel', { score: s.score }) }, String(s.score), el('small', {}, '/100')),
      el('span', {}, fmtDate(s.generatedAt)),
      el('span', {}, s.cert?.status === 'published' ? t('hall.onHedera', { seq: s.cert.sequence }) : t('hall.notRecorded')),
    ),
  );
}
