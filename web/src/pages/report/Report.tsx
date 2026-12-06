// Audit report. Answer first: verdict + one sentence + 4 figures; the rest in linkable views:
//   /report/:hash            resumen
//   /report/:hash/graph      funds-flow graph + counterparties (text alternative)
//   /report/:hash/evidence   full income table (filters, search, sort)
//   /report/:hash/method     rules, thresholds and limits
// /informe/:hash and /piedra/:hash are normalized to /report/:hash.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { Meter, ScoreGauge, SplitBar } from '../../components/Charts';
import { Icon } from '../../components/Icon';
import { Ravens } from '../../components/Ravens';
import { Sheet, type SheetSpec } from '../../components/Sheet';
import { Skeleton, StateBlock } from '../../components/Ui';
import { api, apiErrorText, type ApiResult } from '../../lib/api';
import { fmtDate, fmtNum, fmtPct as fmtPctSafe, t, useLang } from '../../lib/i18n';
import { verdictSentence } from '../../lib/reportText';
import { VERDICT_META, verdictLabel } from '../../lib/verdict';
import { mountVerdictScene, playVerdict } from '../../../../brand/motion/bonk.js';
import { EvidenceView, GraphView, MethodView, OverviewView } from './Views';
import { openDownload, openMore, openReaudit, openShare, openVerify, type Ctx } from './Sheets';

const VIEWS = ['overview', 'graph', 'evidence', 'method'];
const soundEnabled = () => localStorage.getItem('aud-sound') === 'on';

/** Media query reactiva. */
function useMedia(q: string): boolean {
  const [m, setM] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

// Did we come from a just-finished audit? (consumed once per report, even if React mounts twice in development)
const freshCache = new Map<string, boolean>();
function isFresh(hash: string): boolean {
  if (!freshCache.has(hash)) {
    freshCache.set(hash, sessionStorage.getItem('aud-play') === hash);
    sessionStorage.removeItem('aud-play');
  }
  return freshCache.get(hash)!;
}
let scenePlayed = false;

/** Verdict scene (raven and hammer). The brand module paints the content; React does not touch its children. */
function VerdictScene({ verdict, hash, live }: { verdict: any; hash: string; live: (msg: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    mountVerdictScene(el, verdict);
    const fresh = !scenePlayed && isFresh(hash);
    scenePlayed = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (fresh) timer = setTimeout(() => (playVerdict(el, verdict, { sound: soundEnabled(), announce: false }), live(t(`verdict.${verdict}.announce`))), 300);
    else el.classList.add('is-static', 'is-played');
    // Replay button (imperative child: the scene replaces the host's content)
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'replay';
    b.setAttribute('aria-label', t('report.replay'));
    b.innerHTML = '<svg class="aud-icon" aria-hidden="true" focusable="false"><use href="#aud-i-martillo"></use></svg>';
    b.addEventListener('click', () => {
      el.classList.remove('is-static');
      playVerdict(el, verdict, { sound: soundEnabled(), announce: false });
      live(t(`verdict.${verdict}.announce`));
    });
    el.append(b);
    return () => {
      clearTimeout(timer);
      el.replaceChildren();
      el.classList.remove('aud-scene', 'is-static', 'is-played');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verdict, hash]);
  return <div className="hero-v__scene" ref={host} />;
}

function Kpis({ R }: { R: any }) {
  const m = R.metrics;
  const th = R.thresholds.verdict;
  const top = m.topClient?.pct ?? 0;
  const K = ({ label, value, sub, visual }: any) => (
    <div className="kpi">
      <dt>{label}</dt>
      <dd>
        <span className="kpi__value">{value}</span>
        {visual || null}
        {sub ? <span className="kpi__sub">{sub}</span> : null}
      </dd>
    </div>
  );
  return (
    <dl className="kpis">
      <K label={t('kpi.third')} value={fmtPctSafe(m.pct.third)} visual={<SplitBar m={m} legend={false} />} />
      <K label={t('kpi.clients')} value={fmtNum(m.uniqueClients, 0)} sub={t('kpi.clientsSub', { count: m.thirdPartyClients })} />
      <K label={t('kpi.top')} value={fmtPctSafe(top)} sub={t('kpi.topSub', { limit: fmtPctSafe(th.verifiedMaxTopClientPct) })} visual={<Meter pct={top} limit={th.verifiedMaxTopClientPct} bad={top > th.verifiedMaxTopClientPct} label={t('kpi.topAria', { pct: fmtPctSafe(top), limit: fmtPctSafe(th.verifiedMaxTopClientPct) })} />} />
      <K label={t('kpi.score')} value={<span>{fmtNum(R.verdict.score, 0)}<small>/100</small></span>} visual={<ScoreGauge score={R.verdict.score} code={R.verdict.code} />} />
    </dl>
  );
}

/** Audit report page. */
export function Report() {
  const lang = useLang();
  const { hash = '', view: viewParam } = useParams();
  const view = VIEWS.includes(viewParam || '') ? viewParam! : 'overview';
  const [R, setR] = useState<any>(null);
  const [META, setMETA] = useState<any>(null);
  const [failure, setFailure] = useState<ApiResult | null>(null);
  const [sheet, setSheet] = useState<{ id: number; spec: SheetSpec } | null>(null);
  const [liveMsg, setLiveMsg] = useState('');
  const [tick, setTick] = useState(0);
  const narrow = useMedia('(max-width: 720px)');
  const viewRef = useRef<HTMLDivElement>(null);
  const firstView = useRef(true);
  const sheetId = useRef(0);

  useEffect(() => {
    let live = true;
    (async () => {
      const [rep, meta] = await Promise.all([api(`/api/reports/${hash}`), api(`/api/reports/${hash}/meta`)]);
      if (!live) return;
      if (!rep.ok) return setFailure(rep);
      setR(rep.data);
      setMETA(meta.ok ? meta.data : { cert: { status: 'pending_config' } });
    })();
    return () => {
      live = false;
    };
  }, [hash, tick]);

  useEffect(() => {
    if (R) document.title = `${verdictLabel(R.verdict.code)} · ${R.subject.account} · Audithor`;
  }, [R, lang]);

  // On tab change: focus the first heading and keep the tabs in view
  useEffect(() => {
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    const h = viewRef.current?.querySelector('h2');
    if (h) {
      h.setAttribute('tabindex', '-1');
      (h as HTMLElement).focus({ preventScroll: true });
      const tabs = document.querySelector('.tabs');
      if (tabs && tabs.getBoundingClientRect().top < 0) tabs.scrollIntoView({ block: 'start' });
    }
  }, [view]);

  const open = useCallback((spec: SheetSpec | null) => setSheet(spec ? { id: ++sheetId.current, spec } : null), []);

  if (failure) {
    const e = apiErrorText(failure);
    return (
      <div className="page page--report" id="report-root">
        {failure.status === 404 ? (
          <StateBlock code="404" title={t('report.notFound.title')} text={t('report.notFound.text')} actions={<><Link className="aud-btn aud-btn--primary" to="/">{t('common.auditAgent')}</Link><Link className="aud-btn aud-btn--ghost" to="/hall">{t('nav.hall')}</Link></>} />
        ) : (
          <StateBlock art="grieta" title={e.title} text={e.msg} actions={<button className="aud-btn aud-btn--primary" type="button" onClick={() => (setFailure(null), setTick((n) => n + 1))}>{t('common.retry')}</button>} />
        )}
      </div>
    );
  }
  if (!R || !META) {
    return (
      <div className="page page--report" id="report-root">
        <div className="loading" role="status">
          <Ravens text={t('report.loadingBonk')} />
          <Skeleton>
            <div className="skel__hero"></div>
            <div className="skel__row"><div></div><div></div><div></div><div></div></div>
            <div className="skel__block"></div>
          </Skeleton>
        </div>
      </div>
    );
  }

  const ctx: Ctx = { R, META, open };
  const v = R.verdict.code;
  const m = R.metrics;
  const meta = VERDICT_META[v];
  const hasEvidence = R.findings.some((f: any) => (f.kind === 'circular' || f.kind === 'linked') && f.evidence.length);
  const showScene = v !== 'none' && (v !== 'suspect' || hasEvidence);
  const reload = (cert: any) => setMETA((x: any) => ({ ...x, cert }));
  const crumbNames: Record<string, string | null> = { overview: null, graph: t('report.tabs.graph'), evidence: t('report.tabs.evidence'), method: t('report.tabs.method') };
  const tabList: Array<[string, string, number?]> = [
    ['overview', t('report.tabs.overview')],
    ['graph', t('report.tabs.graph')],
    ['evidence', t('report.tabs.evidence'), R.incomeTransactionsTotal],
    ['method', t('report.tabs.method')],
  ];
  const pathFor = (k: string) => `/report/${hash}${k === 'overview' ? '' : `/${k}`}`;

  return (
    <div className={`page page--report${view !== 'overview' ? ' is-sub' : ''}`} id="report-root">
      <nav className="crumbs" aria-label={t('report.breadcrumbs')}>
        <ol>
          <li><Link to="/hall">{t('nav.hall')}</Link></li>
          <li>{view === 'overview' ? <span aria-current="page">{R.subject.account}</span> : <Link to={pathFor('overview')}>{R.subject.account}</Link>}</li>
          {crumbNames[view] ? <li><span aria-current="page">{crumbNames[view]}</span></li> : null}
        </ol>
      </nav>

      <section className="hero-v" data-verdict={v} aria-labelledby="verdict-h">
        <div className="hero-v__top">
          {showScene ? <VerdictScene verdict={v} hash={hash} live={setLiveMsg} /> : <div className="hero-v__scene"><div className="hero-v__stone"><Icon name="piedra" /></div></div>}
          <div className="hero-v__main">
            <p className="eyebrow"><span>{t('report.eyebrow')}</span><span className="eyebrow__flavor">{t('report.flavor')}</span></p>
            <h1 className="hero-v__title" id="verdict-h">
              <span className="aud-visually-hidden">{t('report.h1Prefix', { account: R.subject.account })}</span>
              <span className="hero-v__verdict"><Icon name={meta.icon} />{verdictLabel(v)}</span>
            </h1>
            <p className="hero-v__account"><span className="aud-mono">{R.subject.account}</span>{v !== 'none' ? <span className="hero-v__scene-name">{t(`verdict.${v}.scene`)}</span> : null}</p>
            <p className="hero-v__why">{verdictSentence(R)}</p>
            <p className="hero-v__meta">
              {t('report.meta', { days: R.window.effectiveDays, count: m.totalTxExamined, tx: fmtNum(m.totalTxExamined, 0), date: fmtDate(R.generatedAt) })}
              {!R.window.complete || R.limits.partial ? <span className="notice"><Icon name="grieta" />{t('report.partialHistory', { eff: R.window.effectiveDays, days: R.window.days })}</span> : null}
            </p>
            <p className="aud-visually-hidden" role="status" aria-live="polite">{liveMsg}</p>
          </div>
        </div>
        {v === 'none' ? null : <Kpis R={R} />}
        <div className="hero-v__actions">
          <button type="button" className="aud-btn aud-btn--primary" onClick={() => openVerify(ctx)}><Icon name="runa-dagaz" />{t('actions.verify')}</button>
          <button type="button" className="aud-btn" onClick={() => openShare(ctx)}><Icon name="puente" />{t('actions.share')}</button>
          <button type="button" className="aud-btn aud-btn--ghost" onClick={() => openDownload(ctx)}><Icon name="runa-ansuz" />{t('actions.download')}</button>
          <button type="button" className="aud-btn aud-btn--ghost" onClick={() => openReaudit(ctx)}><Icon name="martillo" />{t('actions.reaudit')}</button>
        </div>
      </section>

      <nav className="tabs" aria-label={t('report.tabs.label')}>
        <ul>
          {tabList.map(([k, label, n]) => (
            <li key={k}>
              <Link to={pathFor(k)} aria-current={k === view ? 'page' : undefined}>
                {label}
                {n ? <span className="tabs__n">{fmtNum(n, 0)}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div id="view" className="view" ref={viewRef}>
        {view === 'overview' ? <OverviewView c={ctx} narrow={narrow} reload={reload} /> : null}
        {view === 'graph' ? <GraphView c={ctx} narrow={narrow} /> : null}
        {view === 'evidence' ? <EvidenceView c={ctx} /> : null}
        {view === 'method' ? <MethodView c={ctx} /> : null}
      </div>

      {/* Sticky bottom bar on mobile: the two main actions + "More". */}
      <div className="action-bar" role="region" aria-label={t('actions.label')}>
        <button type="button" className="aud-btn" onClick={() => openShare(ctx)}><Icon name="puente" />{t('actions.share')}</button>
        <button type="button" className="aud-btn aud-btn--primary" onClick={() => openVerify(ctx)}><Icon name="runa-dagaz" />{t('actions.verifyShort')}</button>
        <button type="button" className="aud-btn aud-btn--icon" aria-label={t('actions.more')} onClick={() => openMore(ctx)}>⋯</button>
      </div>

      {sheet ? <Sheet key={sheet.id} spec={sheet.spec} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

/** /informe/:hash and /piedra/:hash → /report/:hash (keeps the query). */
export function LegacyReportRedirect() {
  const { hash } = useParams();
  const { search } = useLocation();
  return <Navigate to={`/report/${hash}${search}`} replace />;
}
