// Metodología: pregunta, escalera de dictámenes con umbrales en vivo, señales, límites, certificado y API.
import { $, el, icon, t, initShell, onLang } from './ui.js';
import { fmtPct, fmtNum } from './i18n.js';

let th = null;
const root = $('#method-root');

(async () => {
  await initShell();
  try {
    th = (await (await fetch('/api/methodology')).json()).thresholds;
  } catch {
    th = null;
  }
  onLang(render);
  render();
})();

const sec = (id, title, ...kids) => el('section', { class: 'panel', id, 'aria-labelledby': `${id}-h` }, el('h2', { class: 'panel__title', id: `${id}-h` }, title), ...kids);
const n = (v) => (v == null ? '—' : fmtNum(v, 0));
const p = (v) => (v == null ? '—' : fmtPct(v));

function render() {
  const v = th?.verdict || {};
  const s = th?.signals || {};
  const q = t('mpage.question');
  const [before, em, after] = q.split('*');
  root.replaceChildren(
    el('p', { class: 'question' }, before, el('em', {}, em || ''), after || ''),
    el('ul', { class: 'facts-strip' }, ['public', 'rules', 'declared', 'errors'].map((k) => el('li', {}, t(`mpage.facts.${k}`)))),
    el('nav', { 'aria-label': t('mpage.toc') }, el('ul', { class: 'toc' }, [['verdicts', 'mpage.verdicts'], ['signals', 'mpage.signals'], ['limits', 'mpage.limits'], ['certificate', 'mpage.cert'], ['agents', 'mpage.agents']].map(([id, k]) => el('li', {}, el('a', { href: `#${id}` }, t(k)))))),
    sec(
      'verdicts',
      t('mpage.verdicts'),
      el(
        'ol',
        { class: 'ladder' },
        el('li', { 'data-v': 'verified' }, el('h3', {}, icon('sello'), t('verdict.verified.label')), el('ul', {}, el('li', {}, t('mpage.v.third', { pct: p(v.verifiedMinThirdPct) })), el('li', {}, t('mpage.v.clients', { n: n(v.verifiedMinThirdPartyClients) })), el('li', {}, t('mpage.v.top', { pct: p(v.verifiedMaxTopClientPct) })), el('li', {}, t('mpage.v.tx', { n: n(v.minIncomeTx) })))),
        el('li', { 'data-v': 'partial' }, el('h3', {}, icon('grieta'), t('verdict.partial.label')), el('p', {}, t('mpage.v.partial'))),
        el('li', { 'data-v': 'suspect' }, el('h3', {}, icon('rayo'), t('verdict.suspect.label')), el('ul', {}, el('li', {}, t('mpage.v.linked', { pct: p(v.suspectMinLinkedPct) })), el('li', {}, t('mpage.v.circular', { pct: p(v.suspectMinCircularPct) })))),
      ),
      el('p', { class: 'panel__lead', style: 'margin-top:var(--aud-space-4)' }, t('mpage.v.none', { days: n(th?.windowDays) })),
      el('p', { class: 'panel__lead' }, t('mpage.v.score', { max: n(th?.score?.concentrationPenaltyMax), from: p(th?.score?.concentrationPenaltyFrom) })),
    ),
    sec(
      'signals',
      t('mpage.signals'),
      el(
        'ul',
        { class: 'cards' },
        [
          ['hilo', 'origin', { hops: n(th?.maxHops) }],
          ['rayo', 'circular', {}],
          ['runa-thurisaz', 'owner', {}],
          ['cuervo', 'nohistory', { days: n(s.noHistoryMaxAgeDaysBeforeFirstPayment), n: n(s.noHistoryMaxCounterparties) }],
          ['runa-fehu', 'recurring', { n: n(s.recurringMinPayments) }],
          ['balanza', 'concentration', {}],
          ['pozo', 'margin', {}],
        ].map(([ic, k, prm]) => el('li', {}, icon(ic), el('strong', {}, t(`mpage.sig.${k}.name`)), el('span', {}, t(`mpage.sig.${k}.text`, prm)))),
      ),
    ),
    sec('limits', t('mpage.limits'), el('ul', { class: 'plain-list' }, [['l1', {}], ['l2', { n: n(s.hubMinDistinctRecipients) }], ['l3', { pages: n(th?.limits?.maxAgentPages), clients: n(th?.limits?.maxClientsTraced) }], ['l4', {}], ['l5', {}]].map(([k, prm]) => el('li', {}, t(`mpage.lim.${k}`, prm))))),
    sec(
      'certificate',
      t('mpage.cert'),
      el('p', { class: 'panel__lead' }, t('mpage.certLead')),
      el('ol', { class: 'flow-steps' }, ['c1', 'c2', 'c3'].map((k) => el('li', {}, el('strong', {}, t(`mpage.${k}`)), el('span', {}, t(`mpage.${k}d`))))),
      el('a', { class: 'more-link', href: '/verify' }, t('mpage.verifyLink'), el('span', { 'aria-hidden': 'true' }, ' →')),
    ),
    sec(
      'agents',
      t('mpage.agents'),
      el('p', { class: 'panel__lead' }, t('mpage.agentsLead')),
      el('details', { class: 'disclosure', id: 'mcp' }, el('summary', {}, t('mpage.mcp')), el('div', {}, el('p', {}, t('mpage.mcpText')), el('pre', { class: 'code' }, 'POST /mcp  ·  should_pay(account)\nGET /api/should-pay?account=0.0.x'))),
      el('details', { class: 'disclosure' }, el('summary', {}, t('mpage.x402')), el('div', {}, el('p', {}, t('mpage.x402Text')))),
    ),
  );
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
