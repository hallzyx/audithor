// Informe de auditoría. Respuesta primero: dictamen + una frase + 4 cifras; el resto en vistas enlazables:
//   /report/:hash            resumen
//   /report/:hash/graph      grafo de flujo de fondos + contrapartes (alternativa textual)
//   /report/:hash/evidence   tabla completa de ingresos (filtros, búsqueda, orden)
//   /report/:hash/method     reglas, umbrales y límites
// /informe/:hash y /piedra/:hash siguen funcionando (se normalizan a /report/:hash).
import { $, el, icon, t, initShell, onLang, toast, api, apiErrorText, openModal, openDrawer, copyButton, copyable, stateBlock, soundEnabled } from './ui.js';
import { fmtNum, fmtPct, fmtDate, fmtDateTime } from './i18n.js';
import { extLink } from './common.js';
import { VERDICT_META, CLASS_TONE, verdictLabel, classLabel, verdictSentence, ruleChecks, checkText, findingText, signalText, ownerText, limitNotes, SEVERITY_ORDER } from './report-text.js';
import { splitBar, scoreGauge, meter, incomeTimeline } from './charts.js';
import { buildGraph, renderGraph, graphSummary } from './graph.js';
import { bindrune } from '/brand/bindrune/bindrune.js';
import { mountVerdictScene, playVerdict } from '/brand/motion/bonk.js';

const VIEWS = ['overview', 'graph', 'evidence', 'method'];
const parts = location.pathname.split('/').filter(Boolean);
const hash = parts[1];
const root = $('#report-root');
let R; // informe
let META; // estado de la piedra
let CFG;
let view = viewFromPath();
let scenePlayed = false;
const narrow = matchMedia('(max-width: 720px)');

function viewFromPath() {
  const p = location.pathname.split('/').filter(Boolean);
  return p[0] === 'report' && VIEWS.includes(p[2]) ? p[2] : 'overview';
}
const pathFor = (v) => `/report/${hash}${v === 'overview' ? '' : `/${v}`}`;

(async () => {
  await initShell();
  if (parts[0] !== 'report') history.replaceState(null, '', pathFor('overview') + location.search);
  await load();
  onLang(() => R && renderAll());
  addEventListener('popstate', () => {
    view = viewFromPath();
    renderView();
  });
  narrow.addEventListener('change', () => R && (view === 'graph' || view === 'overview') && renderView());
})();

async function load() {
  const [rep, meta, cfg] = await Promise.all([api(`/api/reports/${hash}`), api(`/api/reports/${hash}/meta`), api('/api/config')]);
  if (!rep.ok) {
    root.replaceChildren(errorState(rep));
    return;
  }
  R = rep.data;
  META = meta.ok ? meta.data : { cert: { status: 'pending_config' } };
  CFG = cfg.data || {};
  renderAll();
}

function errorState(res) {
  if (res.status === 404)
    return stateBlock({
      code: '404',
      title: t('report.notFound.title'),
      text: t('report.notFound.text'),
      actions: [el('a', { class: 'aud-btn aud-btn--primary', href: '/' }, t('common.auditAgent')), el('a', { class: 'aud-btn aud-btn--ghost', href: '/hall' }, t('nav.hall'))],
    });
  const e = apiErrorText(res);
  return stateBlock({
    art: 'grieta',
    title: e.title,
    text: e.msg,
    actions: [el('button', { class: 'aud-btn aud-btn--primary', type: 'button', onclick: () => (root.replaceChildren(skeleton()), load()) }, t('common.retry'))],
  });
}
function skeleton() {
  return el('div', { class: 'skel', role: 'status', 'aria-label': t('report.loading') }, el('div', { class: 'skel__hero' }), el('div', { class: 'skel__row' }, el('div'), el('div'), el('div'), el('div')), el('div', { class: 'skel__block' }));
}

// =============================================================== estructura
function renderAll() {
  const v = R.verdict.code;
  document.title = `${verdictLabel(v)} · ${R.subject.account} · Audithor`;
  root.replaceChildren(crumbs(), hero(), tabs(), el('div', { id: 'view', class: 'view' }), actionBar());
  root.classList.toggle('is-sub', view !== 'overview');
  renderView(false);
}

function crumbs() {
  const names = { overview: null, graph: t('report.tabs.graph'), evidence: t('report.tabs.evidence'), method: t('report.tabs.method') };
  const items = [el('li', {}, el('a', { href: '/hall' }, t('nav.hall'))), el('li', {}, view === 'overview' ? el('span', { 'aria-current': 'page' }, R.subject.account) : el('a', { href: pathFor('overview'), 'data-view': 'overview' }, R.subject.account))];
  if (names[view]) items.push(el('li', {}, el('span', { 'aria-current': 'page' }, names[view])));
  const nav = el('nav', { class: 'crumbs', 'aria-label': t('report.breadcrumbs') }, el('ol', {}, items));
  nav.addEventListener('click', onViewLink);
  return nav;
}

function hero() {
  const r = R;
  const v = r.verdict.code;
  const m = r.metrics;
  const meta = VERDICT_META[v];
  const hasEvidence = r.findings.some((f) => (f.kind === 'circular' || f.kind === 'linked') && f.evidence.length);
  const showScene = v !== 'none' && (v !== 'suspect' || hasEvidence);
  const sceneHost = el('div', { class: 'hero-v__scene' });
  const live = el('p', { class: 'aud-visually-hidden', role: 'status', 'aria-live': 'polite' });
  if (showScene) {
    const sc = mountVerdictScene(sceneHost, v);
    const fresh = !scenePlayed && sessionStorage.getItem('aud-play') === r.integrity.hash;
    sessionStorage.removeItem('aud-play');
    scenePlayed = true;
    if (fresh) setTimeout(() => (playVerdict(sc, v, { sound: soundEnabled(), announce: false }), (live.textContent = t(`verdict.${v}.announce`))), 300);
    else sc.classList.add('is-static', 'is-played');
  } else sceneHost.append(el('div', { class: 'hero-v__stone' }, icon('piedra')));

  const head = el(
    'div',
    { class: 'hero-v__main' },
    el('p', { class: 'eyebrow' }, el('span', {}, t('report.eyebrow')), el('span', { class: 'eyebrow__flavor' }, t('report.flavor'))),
    el('h1', { class: 'hero-v__title', id: 'verdict-h' }, el('span', { class: 'aud-visually-hidden' }, t('report.h1Prefix', { account: r.subject.account })), el('span', { class: 'hero-v__verdict' }, icon(meta.icon), verdictLabel(v))),
    el('p', { class: 'hero-v__account' }, el('span', { class: 'aud-mono' }, r.subject.account), v !== 'none' ? el('span', { class: 'hero-v__scene-name' }, t(`verdict.${v}.scene`)) : null),
    el('p', { class: 'hero-v__why' }, verdictSentence(r)),
    el(
      'p',
      { class: 'hero-v__meta' },
      t('report.meta', { days: r.window.effectiveDays, count: m.totalTxExamined, tx: fmtNum(m.totalTxExamined, 0), date: fmtDate(r.generatedAt) }),
      !r.window.complete || r.limits.partial ? el('span', { class: 'notice' }, icon('grieta'), t('report.partialHistory', { eff: r.window.effectiveDays, days: r.window.days })) : null,
    ),
    live,
  );
  const top = el('div', { class: 'hero-v__top' }, sceneHost, head);
  if (showScene) {
    const replay = el('button', { type: 'button', class: 'replay', 'aria-label': t('report.replay') }, icon('martillo'));
    replay.addEventListener('click', () => {
      const sc = sceneHost;
      sc.classList.remove('is-static');
      playVerdict(sc, v, { sound: soundEnabled(), announce: false });
      live.textContent = t(`verdict.${v}.announce`);
    });
    sceneHost.append(replay);
  }
  return el('section', { class: 'hero-v', 'data-verdict': v, 'aria-labelledby': 'verdict-h' }, top, v === 'none' ? null : kpis(), heroActions());
}

function kpis() {
  const m = R.metrics;
  const th = R.thresholds.verdict;
  const top = m.topClient?.pct ?? 0;
  const topBad = top > th.verifiedMaxTopClientPct;
  const k = (label, value, sub, visual) => el('div', { class: 'kpi' }, el('dt', {}, label), el('dd', {}, el('span', { class: 'kpi__value' }, value), visual || null, sub ? el('span', { class: 'kpi__sub' }, sub) : null));
  return el(
    'dl',
    { class: 'kpis' },
    k(t('kpi.third'), fmtPct(m.pct.third), null, splitBar(m, { legend: false })),
    k(t('kpi.clients'), fmtNum(m.uniqueClients, 0), t('kpi.clientsSub', { count: m.thirdPartyClients })),
    k(t('kpi.top'), fmtPct(top), t('kpi.topSub', { limit: fmtPct(th.verifiedMaxTopClientPct) }), meter(top, th.verifiedMaxTopClientPct, { bad: topBad, label: t('kpi.topAria', { pct: fmtPct(top), limit: fmtPct(th.verifiedMaxTopClientPct) }) })),
    k(t('kpi.score'), el('span', {}, fmtNum(R.verdict.score, 0), el('small', {}, '/100')), null, scoreGauge(R.verdict.score, R.verdict.code)),
  );
}

function heroActions() {
  return el(
    'div',
    { class: 'hero-v__actions' },
    el('button', { type: 'button', class: 'aud-btn aud-btn--primary', onclick: verifyModal }, icon('runa-dagaz'), t('actions.verify')),
    el('button', { type: 'button', class: 'aud-btn', onclick: shareModal }, icon('puente'), t('actions.share')),
    el('button', { type: 'button', class: 'aud-btn aud-btn--ghost', onclick: downloadModal }, icon('runa-ansuz'), t('actions.download')),
    el('button', { type: 'button', class: 'aud-btn aud-btn--ghost', onclick: reauditModal }, icon('martillo'), t('actions.reaudit')),
  );
}

function actionBar() {
  // Barra fija inferior en móvil: las dos acciones principales + «Más».
  return el(
    'div',
    { class: 'action-bar', role: 'region', 'aria-label': t('actions.label') },
    el('button', { type: 'button', class: 'aud-btn', onclick: shareModal }, icon('puente'), t('actions.share')),
    el('button', { type: 'button', class: 'aud-btn aud-btn--primary', onclick: verifyModal }, icon('runa-dagaz'), t('actions.verifyShort')),
    el('button', { type: 'button', class: 'aud-btn aud-btn--icon', 'aria-label': t('actions.more'), onclick: moreSheet }, '⋯'),
  );
}

function tabs() {
  const count = R.incomeTransactionsTotal;
  const list = [
    ['overview', t('report.tabs.overview')],
    ['graph', t('report.tabs.graph')],
    ['evidence', t('report.tabs.evidence'), count],
    ['method', t('report.tabs.method')],
  ];
  const nav = el('nav', { class: 'tabs', 'aria-label': t('report.tabs.label') }, el('ul', {}, list.map(([k, label, n]) => el('li', {}, el('a', { href: pathFor(k), 'data-view': k, ...(k === view ? { 'aria-current': 'page' } : {}) }, label, n ? el('span', { class: 'tabs__n' }, fmtNum(n, 0)) : null)))));
  nav.addEventListener('click', onViewLink);
  return nav;
}

function onViewLink(e) {
  const a = e.target.closest('a[data-view]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  go(a.dataset.view);
}
function go(v, focus = true) {
  if (v === view) return;
  view = v;
  history.pushState(null, '', pathFor(v));
  renderView(focus);
}

function renderView(focus = true) {
  const host = $('#view');
  if (!host) return;
  root.classList.toggle('is-sub', view !== 'overview');
  for (const a of root.querySelectorAll('.tabs a[data-view]')) (a.dataset.view === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  root.querySelector('.crumbs')?.replaceWith(crumbs());
  const fn = { overview: overviewView, graph: graphView, evidence: evidenceView, method: methodView }[view];
  host.replaceChildren(...fn());
  if (focus) {
    const h = host.querySelector('h2');
    if (h) {
      h.setAttribute('tabindex', '-1');
      h.focus({ preventScroll: true });
      const tabsEl = root.querySelector('.tabs');
      if (tabsEl && tabsEl.getBoundingClientRect().top < 0) tabsEl.scrollIntoView({ block: 'start' });
    }
  }
}

// =============================================================== vistas
const section = (id, title, ...kids) => el('section', { class: 'panel', 'aria-labelledby': id }, el('h2', { class: 'panel__title', id }, title), ...kids);
const sectionHead = (id, title, extra) => el('div', { class: 'panel__head' }, el('h2', { class: 'panel__title', id }, title), extra || null);

function overviewView() {
  const r = R;
  const out = [];
  if (r.verdict.code === 'none') {
    out.push(
      section(
        'ov-empty',
        t('report.none.title'),
        stateInline('piedra', t('report.none.bonk'), t('report.none.text', { days: r.window.days, account: r.subject.account })),
      ),
    );
    out.push(certificateCard());
    return out;
  }
  // 1 · por qué (reglas como checklist visual)
  out.push(section('ov-why', t('report.why.title'), rulesList(r.verdict.code === 'suspect' ? ruleChecks(r).suspect : ruleChecks(r).verified, true), moreLink('method', t('report.why.more'))));
  // 2 · de dónde viene el dinero
  out.push(section('ov-money', t('report.money.title'), splitBar(r.metrics), el('h3', { class: 'panel__sub' }, t('report.money.weekly')), incomeTimeline(r)));
  // 3 · hallazgos
  out.push(findingsPanel());
  // 4 · flujo de fondos (vista previa)
  const g = buildGraph(r, { max: 6 });
  const gr = renderGraph(g, { narrow: narrow.matches, interactive: false });
  const prev = el('a', { class: 'graph-preview', href: pathFor('graph'), 'data-view': 'graph', 'aria-label': t('report.flow.open') }, gr.svg);
  prev.addEventListener('click', onViewLink);
  out.push(section('ov-flow', t('report.flow.title'), el('p', { class: 'panel__lead' }, graphSummary(g)), legend(), prev, moreLink('graph', t('report.flow.open'))));
  // 5 · certificado (secundario)
  out.push(certificateCard());
  // 6 · todas las cifras (divulgación progresiva)
  out.push(allFigures());
  return out;
}

function stateInline(art, title, text) {
  return el('div', { class: 'state state--inline' }, el('div', { class: 'state__art', 'aria-hidden': 'true' }, icon(art)), el('p', { class: 'state__title' }, title), el('p', { class: 'state__text' }, text));
}
function moreLink(v, label) {
  const a = el('a', { class: 'more-link', href: pathFor(v), 'data-view': v }, label, el('span', { 'aria-hidden': 'true' }, ' →'));
  a.addEventListener('click', onViewLink);
  return a;
}

function rulesList(checks, compact) {
  return el(
    'ul',
    { class: 'rules' },
    checks.map((c) => {
      const tx = checkText(c);
      const showBar = c.pct !== undefined;
      return el(
        'li',
        { class: `rule ${c.ok ? 'is-ok' : 'is-fail'}` },
        el('span', { class: 'rule__mark', 'aria-hidden': 'true' }, c.ok ? '✓' : '✕'),
        el('div', { class: 'rule__body' }, el('p', { class: 'rule__label' }, tx.label, el('span', { class: 'aud-visually-hidden' }, ` (${c.ok ? t('rules.pass') : t('rules.fail')})`)), compact ? null : el('p', { class: 'rule__detail' }, tx.detail), showBar ? meter(c.pct, c.min ?? c.max, { bad: !c.ok, label: tx.detail }) : null),
        el('p', { class: 'rule__value' }, el('strong', {}, c.value), el('span', {}, `${c.op} ${c.limit}`)),
      );
    }),
  );
}

function findingsPanel() {
  const list = [...R.findings].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  if (!list.length) return section('ov-findings', t('report.findings.title'), stateInline('cuervo', t('report.findings.emptyTitle'), t('report.findings.emptyText')));
  return section(
    'ov-findings',
    t('report.findings.title'),
    el(
      'ul',
      { class: 'findings-list' },
      list.map((f) => {
        const tx = findingText(f, R);
        return el(
          'li',
          {},
          el(
            'button',
            { type: 'button', class: `finding-row sev-${f.severity}`, 'data-kind': f.kind, onclick: () => findingDrawer(f), 'aria-haspopup': 'dialog' },
            el('span', { class: 'finding-row__sev' }, t(`severity.${f.severity}`)),
            el('span', { class: 'finding-row__body' }, el('strong', {}, tx.title), el('span', {}, tx.text)),
            el('span', { class: 'finding-row__go', 'aria-hidden': 'true' }, '›'),
          ),
        );
      }),
    ),
  );
}

function legend() {
  return el(
    'ul',
    { class: 'legend legend--graph' },
    ['third', 'linked', 'circular', 'unverified'].map((c) => el('li', {}, el('i', { class: `key c-${c}` }), classLabel(c))),
    el('li', {}, el('i', { class: 'key key--loop' }), t('graph.loopKey')),
  );
}

function certificateCard() {
  const r = R;
  const cert = META.cert || { status: 'pending_config' };
  const published = cert.status === 'published';
  const topicId = cert.topicId || META.topicId;
  const rune = el('div', { class: 'cert__rune', 'aria-hidden': 'true' });
  rune.innerHTML = bindrune(r.subject.account, { size: 64, theme: 'dark', caption: false }); // SVG generado localmente a partir de un ID validado
  const status = published ? t('cert.published', { date: fmtDate(cert.publishedAt || r.generatedAt), topic: topicId, seq: cert.sequence }) : cert.status === 'failed' ? t('cert.failed') : META.hcsConfigured ? t('cert.notRecorded') : t('cert.pendingConfig');
  const actions = [el('button', { type: 'button', class: 'aud-btn aud-btn--sm', onclick: verifyModal }, icon('runa-dagaz'), t('actions.verify'))];
  if (published) actions.push(el('a', { class: 'aud-btn aud-btn--sm aud-btn--ghost', href: `https://hashscan.io/${r.network}/topic/${topicId}`, target: '_blank', rel: 'noopener noreferrer' }, t('cert.hashscan'), el('span', { class: 'aud-visually-hidden' }, ` ${t('common.newTab')}`)));
  else if (META.hcsConfigured) {
    const b = el('button', { type: 'button', class: 'aud-btn aud-btn--sm aud-btn--ghost' }, icon('sello'), t('cert.record'));
    b.addEventListener('click', () => record(b));
    actions.push(b);
  }
  return el(
    'section',
    { class: 'panel cert', 'data-status': published ? 'published' : 'pending', 'aria-labelledby': 'ov-cert' },
    el('div', { class: 'cert__in' }, rune, el('div', {}, el('h2', { class: 'panel__title', id: 'ov-cert' }, t('cert.title')), el('p', { class: 'cert__flavor' }, t('cert.flavor')), el('p', { class: 'cert__status' }, el('span', { class: `dot ${published ? 'is-ok' : ''}`, 'aria-hidden': 'true' }), status), el('p', { class: 'cert__hash' }, t('cert.hash'), ' ', copyable(r.integrity.hash, `${r.integrity.hash.slice(0, 10)}…${r.integrity.hash.slice(-6)}`)))),
    el('div', { class: 'cert__actions' }, actions),
  );
}

async function record(btn) {
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  const res = await api(`/api/reports/${R.integrity.hash}/publish`, { method: 'POST' });
  if (res.data?.certificate?.status === 'published') {
    META.cert = res.data.certificate;
    toast('success', t('cert.recordedToast'), t('cert.recordedToastMsg', { topic: res.data.certificate.topicId, seq: res.data.certificate.sequence }));
    renderAll();
  } else {
    toast('error', t('cert.recordFailed'), t('cert.recordFailedMsg'));
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
  }
}

function allFigures() {
  const m = R.metrics;
  const sym = m.primaryAsset.symbol;
  const f = (k, v, neg) => el('div', { class: `fig ${neg ? 'is-neg' : ''}` }, el('dt', {}, k), el('dd', {}, v));
  return el(
    'details',
    { class: 'disclosure' },
    el('summary', {}, el('span', {}, t('figures.title')), el('span', { class: 'disclosure__hint' }, t('figures.hint', { sym }))),
    el(
      'dl',
      { class: 'figs' },
      f(t('figures.income'), `${fmtNum(m.income, 4)} ${sym}`),
      f(t('figures.third'), `${fmtNum(m.incomeThirdParty, 4)} ${sym}`),
      f(t('figures.incomeTx'), fmtNum(m.incomeTxCount, 0)),
      f(t('figures.costs'), `${fmtNum(m.costs, 4)} ${sym}`),
      f(t('figures.fees'), `${fmtNum(m.networkFees, 4)} ${sym}`),
      f(t('figures.margin'), `${fmtNum(m.margin, 4)} ${sym}`, m.margin < 0),
      f(t('figures.thirdMargin'), `${fmtNum(m.thirdPartyMargin, 4)} ${sym}`, m.thirdPartyMargin < 0),
      f(t('figures.recurring'), fmtNum(m.recurringClients, 0)),
      f(t('figures.owner'), `${fmtNum(m.ownerContributions, 4)} ${sym}`),
      ...m.otherAssets.map((a) => f(t('figures.other', { sym: a.symbol }), `+${fmtNum(a.income, 6)} / −${fmtNum(a.costs, 6)}`)),
    ),
  );
}

// ---------------------------------------------------------------- grafo
function graphView() {
  const g = buildGraph(R, { max: 12 });
  const gr = renderGraph(g, { narrow: narrow.matches, zoom: true, onSelect: nodeDrawer });
  const tools = el(
    'div',
    { class: 'graph-tools', role: 'toolbar', 'aria-label': t('graph.tools') },
    el('button', { type: 'button', class: 'aud-btn aud-btn--sm aud-btn--icon', 'aria-label': t('graph.zoomIn'), onclick: gr.zoomIn }, '+'),
    el('button', { type: 'button', class: 'aud-btn aud-btn--sm aud-btn--icon', 'aria-label': t('graph.zoomOut'), onclick: gr.zoomOut }, '−'),
    el('button', { type: 'button', class: 'aud-btn aud-btn--sm', onclick: gr.reset }, t('graph.reset')),
  );
  const frame = el('div', { class: 'graph-frame', style: `--gh:${Math.round(gr.height)}px` }, gr.svg, tools);
  const hidden = g.hidden ? el('p', { class: 'panel__lead' }, t('graph.hidden', { count: g.hidden })) : null;
  return [
    el('section', { class: 'panel panel--wide', 'aria-labelledby': 'g-title' }, sectionHead('g-title', t('report.flow.title')), el('p', { class: 'panel__lead' }, graphSummary(g), ' ', t('graph.hint')), legend(), frame, hidden),
    counterpartiesPanel(),
  ];
}

function counterpartiesPanel() {
  const sym = R.metrics.primaryAsset.symbol;
  const total = R.metrics.income || 1;
  const rows = [...R.clients].sort((a, b) => b.income - a.income);
  return section(
    'cp-title',
    t('report.counterparties.title'),
    el('p', { class: 'panel__lead' }, t('report.counterparties.lead', { count: rows.length })),
    rows.length
      ? el(
          'table',
          { class: 'rtable' },
          el('caption', { class: 'aud-visually-hidden' }, t('report.counterparties.caption', { account: R.subject.account })),
          el('thead', {}, el('tr', {}, [t('table.account'), t('table.class'), t('table.income', { sym }), t('table.payments'), t('table.signal')].map((h, i) => el('th', { scope: 'col', class: i === 2 || i === 3 ? 'num' : null }, h)))),
          el(
            'tbody',
            {},
            rows.map((c) =>
              el(
                'tr',
                { 'data-flag': CLASS_TONE[c.class] || null },
                el('td', { 'data-label': t('table.account') }, el('button', { type: 'button', class: 'linkish aud-mono', onclick: () => clientDrawer(c.account), 'aria-haspopup': 'dialog' }, c.account)),
                el('td', { 'data-label': t('table.class') }, chip(c.class)),
                el('td', { class: 'num', 'data-label': t('table.income', { sym }) }, el('span', { class: 'share' }, el('span', { class: `share__bar c-${c.class}`, style: `width:${Math.max(2, (100 * c.income) / total)}%` })), fmtNum(c.income, 4)),
                el('td', { class: 'num', 'data-label': t('table.payments') }, fmtNum(c.payments, 0)),
                el('td', { class: 'sig', 'data-label': t('table.signal') }, signalText(c.signals[0] || '')),
              ),
            ),
          ),
        )
      : stateInline('cuervo', t('report.counterparties.emptyTitle'), t('report.counterparties.empty')),
  );
}

// ---------------------------------------------------------------- evidencias
const PAGE = 25;
function evidenceView() {
  const r = R;
  const all = r.incomeTransactions;
  const sym = r.metrics.primaryAsset.symbol;
  const st = { cls: 'all', q: '', sort: 'new', shown: PAGE };
  const counts = all.reduce((a, x) => ((a[x.class] = (a[x.class] || 0) + 1), a), {});
  const tbody = el('tbody');
  const status = el('p', { class: 'ev-status', role: 'status', 'aria-live': 'polite' });
  const more = el('button', { type: 'button', class: 'aud-btn aud-btn--sm' }, t('evidence.more'));
  const empty = el('div', { hidden: true }, stateInline('cuervo', t('evidence.emptyTitle'), t('evidence.empty')));
  const rows = () => {
    const q = st.q.trim().toLowerCase();
    let list = all.filter((x) => (st.cls === 'all' || x.class === st.cls) && (!q || x.counterparty.includes(q) || x.consensusTimestamp.includes(q) || (x.transactionId || '').toLowerCase().includes(q)));
    const ts = (x) => Number(x.consensusTimestamp);
    list = list.sort(st.sort === 'old' ? (a, b) => ts(a) - ts(b) : st.sort === 'amount' ? (a, b) => b.amount - a.amount : (a, b) => ts(b) - ts(a));
    return list;
  };
  const draw = () => {
    const list = rows();
    tbody.replaceChildren(
      ...list.slice(0, st.shown).map((x) =>
        el(
          'tr',
          { 'data-flag': CLASS_TONE[x.class] || null },
          el('td', { class: 'when', 'data-label': t('table.date') }, fmtDateTime(new Date(Number(x.consensusTimestamp) * 1000).toISOString())),
          el('td', { 'data-label': t('table.counterparty') }, el('button', { type: 'button', class: 'linkish aud-mono', onclick: () => clientDrawer(x.counterparty), 'aria-haspopup': 'dialog' }, x.counterparty)),
          el('td', { class: 'num', 'data-label': t('table.amount') }, `+${fmtNum(x.amount, 6)} ${x.asset === 'HBAR' ? 'ℏ' : x.asset}`),
          el('td', { 'data-label': t('table.class') }, chip(x.class)),
          el('td', { class: 'sig', 'data-label': t('table.signal') }, sigCell(x.signal)),
          el('td', { class: 'txc', 'data-label': t('table.tx') }, extLink(x.url, t('evidence.open'), 'aud-link tx-link')),
        ),
      ),
    );
    status.textContent = t('evidence.status', { shown: fmtNum(Math.min(st.shown, list.length), 0), count: list.length, total: fmtNum(list.length, 0) }) + (r.incomeTransactionsTotal > all.length ? ` ${t('evidence.truncated', { n: fmtNum(all.length, 0), total: fmtNum(r.incomeTransactionsTotal, 0) })}` : '');
    more.hidden = st.shown >= list.length;
    empty.hidden = list.length > 0;
  };
  more.addEventListener('click', () => ((st.shown += PAGE * 2), draw()));
  const chips = el('div', { class: 'chips', role: 'group', 'aria-label': t('evidence.filter') });
  for (const k of ['all', 'third', 'linked', 'circular', 'unverified', 'unanalyzed'].filter((k) => k === 'all' || counts[k])) {
    const b = el('button', { type: 'button', class: 'chip-btn', 'aria-pressed': String(k === 'all') }, k === 'all' ? t('evidence.all') : classLabel(k), el('span', { class: 'chip-btn__n' }, fmtNum(k === 'all' ? all.length : counts[k], 0)));
    b.addEventListener('click', () => {
      st.cls = k;
      st.shown = PAGE;
      for (const x of chips.children) x.setAttribute('aria-pressed', String(x === b));
      draw();
    });
    chips.append(b);
  }
  const search = el('input', { class: 'aud-input', type: 'search', id: 'ev-q', placeholder: t('evidence.searchPh'), autocomplete: 'off', spellcheck: 'false' });
  search.addEventListener('input', () => ((st.q = search.value), (st.shown = PAGE), draw()));
  const sort = el('select', { class: 'aud-input select', id: 'ev-sort' }, ['new', 'old', 'amount'].map((k) => el('option', { value: k }, t(`evidence.sort.${k}`))));
  sort.addEventListener('change', () => ((st.sort = sort.value), draw()));
  draw();
  return [
    el(
      'section',
      { class: 'panel panel--wide', 'aria-labelledby': 'ev-title' },
      sectionHead('ev-title', t('evidence.title')),
      el('p', { class: 'panel__lead' }, t('evidence.lead', { sym })),
      el('div', { class: 'toolbar' }, el('div', { class: 'toolbar__field' }, el('label', { class: 'aud-label', for: 'ev-q' }, t('evidence.search')), search), el('div', { class: 'toolbar__field toolbar__field--sort' }, el('label', { class: 'aud-label', for: 'ev-sort' }, t('evidence.sortLabel')), sort)),
      chips,
      status,
      el('table', { class: 'rtable rtable--ev' }, el('caption', { class: 'aud-visually-hidden' }, t('evidence.caption', { account: r.subject.account })), el('thead', {}, el('tr', {}, [t('table.date'), t('table.counterparty'), t('table.amount'), t('table.class'), t('table.signal'), t('table.tx')].map((h, i) => el('th', { scope: 'col', class: i === 2 ? 'num' : null }, h)))), tbody),
      empty,
      el('p', { class: 'more-row' }, more),
    ),
  ];
}

/** Señal sin repetir «Pago x402 vía facilitador…» en cada fila: se resume en una etiqueta x402. */
function sigCell(signal) {
  const parts = String(signal || '').split(' · ');
  const x402 = parts.find((p) => p.startsWith('Pago x402'));
  const rest = parts.filter((p) => p !== x402).join(' · ');
  return [x402 ? el('span', { class: 'aud-chip aud-chip--info', title: signalText(x402) }, 'x402') : null, x402 && rest ? ' ' : null, signalText(rest)];
}

// ---------------------------------------------------------------- método
function methodView() {
  const r = R;
  const th = r.thresholds;
  const checks = ruleChecks(r);
  const kv = (k, v) => [el('dt', {}, k), el('dd', {}, v)];
  return [
    section('m-rules', t('method.rules'), el('p', { class: 'panel__lead' }, t('method.rulesLead')), el('h3', { class: 'panel__sub' }, t('method.suspectRules')), rulesList(checks.suspect), el('h3', { class: 'panel__sub' }, t('method.verifiedRules')), rulesList(checks.verified)),
    section(
      'm-owner',
      t('method.owners'),
      r.owners.detected.length
        ? el('ul', { class: 'plain-list' }, r.owners.detected.map((o) => el('li', {}, extLink(o.url, o.account, 'aud-link aud-mono'), ' — ', ownerText(o))))
        : el('p', { class: 'panel__lead' }, t('method.noOwners')),
    ),
    section(
      'm-th',
      t('method.thresholds'),
      el(
        'dl',
        { class: 'kv2' },
        kv(t('method.th.window'), t('method.th.days', { n: th.windowDays })),
        kv(t('method.th.hops'), fmtNum(th.maxHops, 0)),
        kv(t('method.th.noHistory'), t('method.th.noHistoryV', { n: th.signals.noHistoryMaxCounterparties, d: th.signals.noHistoryMaxAgeDaysBeforeFirstPayment })),
        kv(t('method.th.recurring'), t('method.th.recurringV', { n: th.signals.recurringMinPayments })),
        kv(t('method.th.hub'), t('method.th.hubV', { n: th.signals.hubMinDistinctRecipients })),
        kv(t('method.th.requests'), fmtNum(r.limits.mirrorRequests, 0)),
      ),
    ),
    section('m-lim', t('method.limits'), el('ul', { class: 'plain-list' }, limitNotes(r).map((n) => el('li', {}, n)))),
    section(
      'm-tech',
      t('method.tech'),
      el(
        'dl',
        { class: 'kv2' },
        kv(t('method.techK.engine'), `${r.engineVersion} · ${r.methodologyVersion || '—'}`),
        kv(t('method.techK.network'), r.network),
        kv(t('method.techK.issued'), fmtDateTime(r.generatedAt)),
        kv(t('method.techK.window'), `${fmtDate(r.window.from)} → ${fmtDate(r.window.to)}`),
        kv(t('method.techK.hash'), copyable(r.integrity.hash, `${r.integrity.hash.slice(0, 12)}…${r.integrity.hash.slice(-8)}`)),
      ),
      el('p', { class: 'disclaimer' }, t('method.disclaimer'), ' ', el('a', { class: 'aud-link', href: '/methodology' }, t('method.full')), '.'),
    ),
  ];
}

// =============================================================== drawers
function chip(cls) {
  const tone = CLASS_TONE[cls];
  return el('span', { class: `aud-chip ${tone ? `aud-chip--${tone} aud-chip--dot` : ''}` }, classLabel(cls));
}
const hs = (kind, id) => `https://hashscan.io/${R.network}/${kind}/${id}`;
const factList = (pairs) => el('dl', { class: 'facts' }, pairs.filter(Boolean).map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v))));
function pathChain(path) {
  return el('ol', { class: 'chain', 'aria-label': t('drawer.path') }, path.map((p) => el('li', { class: p === R.subject.account ? 'is-agent' : '' }, p)));
}
function txList(list) {
  if (!list.length) return null;
  return el('ul', { class: 'tx-list' }, list.slice(0, 10).map((x) => el('li', {}, el('span', {}, fmtDateTime(new Date(Number(x.consensusTimestamp) * 1000).toISOString())), el('span', { class: 'num' }, `+${fmtNum(x.amount, 6)} ${x.asset === 'HBAR' ? 'ℏ' : x.asset}`), extLink(x.url, t('evidence.open')))));
}

function clientDrawer(account) {
  const c = R.clients.find((k) => k.account === account);
  const sym = R.metrics.primaryAsset.symbol;
  const txs = R.incomeTransactions.filter((x) => x.counterparty === account);
  if (!c) {
    return openDrawer({ label: t('drawer.counterparty'), title: account, body: el('div', {}, el('p', {}, t('drawer.unknown')), txList(txs)), actions: [extLink(hs('account', account), t('drawer.hashscan'), 'aud-btn aud-btn--primary')] });
  }
  const share = R.metrics.income ? (100 * c.income) / R.metrics.income : 0;
  const ts = (s) => (s ? fmtDate(new Date(Number(s) * 1000).toISOString()) : '—');
  openDrawer({
    label: t('drawer.counterparty'),
    title: c.account,
    body: el(
      'div',
      { class: 'drawer-body' },
      el('p', {}, chip(c.class), c.recurring ? el('span', { class: 'aud-chip' }, t('drawer.recurring')) : null),
      factList([
        [t('drawer.paid'), `${fmtNum(c.income, 4)} ${sym} · ${fmtPct(Math.round(share * 10) / 10)}`],
        [t('drawer.payments'), fmtNum(c.payments, 0)],
        [t('drawer.first'), ts(c.firstPayment)],
        [t('drawer.last'), ts(c.lastPayment)],
      ]),
      c.signals.length ? el('div', {}, el('h3', { class: 'drawer-h' }, t('drawer.signals')), el('ul', { class: 'plain-list' }, c.signals.map((s) => el('li', {}, signalText(s))))) : null,
      c.path ? el('div', {}, el('h3', { class: 'drawer-h' }, t('drawer.path')), pathChain(c.path)) : null,
      txs.length ? el('div', {}, el('h3', { class: 'drawer-h' }, t('drawer.txs', { count: txs.length })), txList(txs)) : null,
    ),
    actions: [extLink(hs('account', c.account), t('drawer.hashscan'), 'aud-btn aud-btn--primary')],
  });
}

function nodeDrawer(n) {
  if (!n) return;
  if (n.kind === 'client') return clientDrawer(n.id);
  if (n.kind === 'agent') {
    return openDrawer({
      label: t('graph.agent'),
      title: n.id,
      body: el('div', { class: 'drawer-body' }, el('p', {}, el('span', { class: `aud-chip aud-chip--${VERDICT_META[R.verdict.code].chip}` }, verdictLabel(R.verdict.code))), el('p', {}, verdictSentence(R)), factList([[t('kpi.clients'), fmtNum(R.metrics.uniqueClients, 0)], [t('figures.income'), `${fmtNum(R.metrics.income, 4)} ${R.metrics.primaryAsset.symbol}`]])),
      actions: [extLink(R.subject.url, t('drawer.hashscan'), 'aud-btn aud-btn--primary')],
    });
  }
  if (n.kind === 'more') {
    const rest = [...R.clients].sort((a, b) => b.income - a.income).slice(12);
    return openDrawer({
      label: t('drawer.group'),
      title: t('graph.more', { count: n.count }),
      body: el('ul', { class: 'plain-list' }, rest.map((c) => el('li', {}, el('button', { type: 'button', class: 'linkish aud-mono', onclick: () => clientDrawer(c.account) }, c.account), ' · ', classLabel(c.class), ' · ', fmtNum(c.income, 4)))),
    });
  }
  const via = R.clients.filter((c) => c.path?.includes(n.id));
  openDrawer({
    label: n.kind === 'owner' ? t('graph.owner') : t('graph.source'),
    title: n.id,
    body: el(
      'div',
      { class: 'drawer-body' },
      el('p', {}, n.kind === 'owner' && n.owner ? ownerText(n.owner) : t('drawer.sourceText', { cls: classLabel(n.cls).toLowerCase() })),
      via.length ? el('div', {}, el('h3', { class: 'drawer-h' }, t('drawer.reaches')), via.map((c) => pathChain(c.path))) : null,
    ),
    actions: [extLink(hs('account', n.id), t('drawer.hashscan'), 'aud-btn aud-btn--primary')],
  });
}

function findingDrawer(f) {
  const tx = findingText(f, R);
  openDrawer({
    label: t(`severity.${f.severity}`),
    title: tx.title,
    body: el(
      'div',
      { class: 'drawer-body' },
      el('p', {}, tx.text),
      f.accounts.length
        ? el(
            'div',
            {},
            el('h3', { class: 'drawer-h' }, t('drawer.accounts', { count: f.accounts.length })),
            el('ul', { class: 'plain-list' }, f.accounts.slice(0, 12).map((a) => el('li', {}, el('button', { type: 'button', class: 'linkish aud-mono', onclick: () => clientDrawer(a.account) }, a.account), a.signal ? el('span', { class: 'aud-muted' }, ` · ${signalText(a.signal)}`) : null, a.path ? pathChain(a.path) : null))),
          )
        : null,
      f.evidence.length ? el('div', {}, el('h3', { class: 'drawer-h' }, t('drawer.evidence', { count: f.evidence.length })), el('ul', { class: 'tx-list' }, f.evidence.map((e) => el('li', {}, extLink(e.url, e.consensusTimestamp, 'aud-link aud-mono'))))) : null,
      el('p', { class: 'aud-muted small' }, t('drawer.ethics')),
    ),
  });
}

// =============================================================== modales
function verifyModal() {
  const cert = META.cert || {};
  const published = cert.status === 'published';
  const topicId = cert.topicId || META.topicId;
  const cmd = published ? `npm run verify -- --topic ${topicId} --seq ${cert.sequence}` : `curl -s ${location.origin}/api/reports/${R.integrity.hash} | sha256sum`;
  const steps = el(
    'ol',
    { class: 'steps-v' },
    el('li', { class: 'is-done' }, el('strong', {}, t('verifyModal.s1')), el('span', {}, t('verifyModal.s1d'))),
    el('li', { class: published ? 'is-done' : 'is-pending' }, el('strong', {}, t('verifyModal.s2')), el('span', {}, published ? t('verifyModal.s2ok', { topic: topicId, seq: cert.sequence }) : t('verifyModal.s2no'))),
    el('li', {}, el('strong', {}, t('verifyModal.s3')), el('span', {}, t('verifyModal.s3d'))),
  );
  openModal({
    title: t('verifyModal.title'),
    subtitle: t('verifyModal.sub'),
    body: el('div', { class: 'modal-body' }, steps, el('details', { class: 'disclosure disclosure--flat' }, el('summary', {}, t('verifyModal.cli')), el('pre', { class: 'code' }, cmd), copyButton(cmd))),
    actions: [
      el('a', { class: 'aud-btn aud-btn--primary', href: published ? `/verify?topic=${topicId}&seq=${cert.sequence}` : `/verify?hash=${R.integrity.hash}` }, icon('runa-dagaz'), t('verifyModal.go')),
      published ? extLink(hs('topic', topicId), t('cert.hashscan'), 'aud-btn aud-btn--ghost') : null,
    ].filter(Boolean),
  });
}

function shareModal() {
  const url = `${location.origin}${pathFor('overview')}`;
  const badge = `${location.origin}/badge/${R.subject.account}.svg`;
  const md = `[![Audithor](${badge})](${url})`;
  openModal({
    title: t('shareModal.title'),
    subtitle: t('shareModal.sub'),
    body: el(
      'div',
      { class: 'modal-body' },
      el('label', { class: 'aud-label', for: 'share-url' }, t('shareModal.link')),
      el('div', { class: 'copy-row' }, el('input', { class: 'aud-input', id: 'share-url', readonly: true, value: url }), copyButton(url, t('common.copy'), 'aud-btn aud-btn--primary')),
      el('p', { class: 'aud-label' }, t('shareModal.badge')),
      el('div', { class: 'badge-prev' }, el('img', { src: badge, alt: t('shareModal.badgeAlt', { verdict: verdictLabel(R.verdict.code) }), height: 28 })),
      el('label', { class: 'aud-label', for: 'share-md' }, t('shareModal.markdown')),
      el('div', { class: 'copy-row' }, el('input', { class: 'aud-input aud-mono', id: 'share-md', readonly: true, value: md }), copyButton(md)),
    ),
  });
}

function downloadModal() {
  const name = `audithor-${R.subject.account}-${R.integrity.hash.slice(0, 8)}.json`;
  const size = new Blob([JSON.stringify(R)]).size;
  openModal({
    title: t('downloadModal.title'),
    subtitle: t('downloadModal.sub'),
    body: el('div', { class: 'modal-body' }, factList([[t('downloadModal.file'), el('span', { class: 'aud-mono' }, name)], [t('downloadModal.size'), `${fmtNum(size / 1024, 1)} KB`], [t('cert.hash'), copyable(R.integrity.hash, `${R.integrity.hash.slice(0, 12)}…`)]])),
    actions: [el('a', { class: 'aud-btn aud-btn--primary', href: `/api/reports/${R.integrity.hash}`, download: name }, icon('runa-ansuz'), t('downloadModal.go'))],
  });
}

function moreSheet() {
  const d = openModal({
    title: t('actions.more'),
    body: el(
      'div',
      { class: 'menu-list' },
      el('button', { type: 'button', onclick: () => (d.close(), downloadModal()) }, icon('runa-ansuz'), t('actions.download')),
      el('button', { type: 'button', onclick: () => (d.close(), reauditModal()) }, icon('martillo'), t('actions.reaudit')),
      el('a', { href: '/methodology' }, icon('balanza'), t('nav.method')),
    ),
  });
}

const STAGES = ['read', 'trace', 'verdict', 'stone'];
function reauditModal() {
  const consent = el('input', { type: 'checkbox', id: 're-consent' });
  const listed = el('input', { type: 'checkbox', id: 're-listed', checked: true });
  const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
  const stages = el('ol', { class: 'stages', hidden: true }, STAGES.map((s) => el('li', { 'data-stage': s }, el('span', { class: 'stages__mark', 'aria-hidden': 'true' }), t(`stages.${s}`))));
  const note = el('p', { class: 'aud-muted small', hidden: true }, t('stages.note'));
  const go = el('button', { type: 'button', class: 'aud-btn aud-btn--primary' }, icon('martillo'), el('span', {}, t('reaudit.go')));
  const d = openModal({
    title: t('reaudit.title'),
    subtitle: t('reaudit.sub', { account: R.subject.account, days: R.thresholds.windowDays }),
    body: el('div', { class: 'modal-body' }, el('label', { class: 'check-row' }, consent, el('span', {}, t('reaudit.consent'))), el('label', { class: 'check-row' }, listed, el('span', {}, t('reaudit.listed'))), err, stages, note),
    actions: [go],
  });
  let timer;
  go.addEventListener('click', async () => {
    err.hidden = true;
    if (!consent.checked) {
      err.textContent = t('errors.consent_required.msg');
      err.hidden = false;
      consent.focus();
      return;
    }
    go.disabled = true;
    go.setAttribute('aria-busy', 'true');
    stages.hidden = false;
    note.hidden = false;
    // Etapas visuales: avanzan con el tiempo pero la última solo se marca al recibir la respuesta real.
    let i = 0;
    const paint = () => [...stages.children].forEach((li, k) => li.setAttribute('data-state', k < i ? 'done' : k === i ? 'active' : 'todo'));
    paint();
    timer = setInterval(() => i < STAGES.length - 2 && (i++, paint()), 2500);
    const res = await api('/api/audits', { method: 'POST', body: JSON.stringify({ account: R.subject.account, consent: true, listed: listed.checked }) });
    clearInterval(timer);
    if (res.ok && res.data?.hash) {
      i = STAGES.length;
      paint();
      sessionStorage.setItem('aud-play', res.data.hash);
      location.href = `/report/${res.data.hash}`;
      return;
    }
    const e = apiErrorText(res);
    err.textContent = `${e.title}. ${e.msg}`;
    err.hidden = false;
    stages.hidden = true;
    note.hidden = true;
    go.disabled = false;
    go.removeAttribute('aria-busy');
  });
  d.addEventListener('close', () => clearInterval(timer));
}

