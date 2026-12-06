// Report views: overview, graph, evidence and method.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { IncomeTimeline, Meter, SplitBar } from '../../components/Charts';
import { Icon } from '../../components/Icon';
import { toast } from '../../components/Toasts';
import { Copyable, ExtLink } from '../../components/Ui';
import { api } from '../../lib/api';
import { fmtDate, fmtDateTime, fmtNum, t } from '../../lib/i18n';
import { bindrune } from '../../../../brand/bindrune/bindrune.js';
import { CLASS_TONE, SEVERITY_ORDER, checkText, classLabel, findingText, limitNotes, ownerText, ruleChecks, signalText } from '../../lib/reportText';
import { buildGraph, graphSummary, renderGraph } from '../../viz/graph';
import { ClassChip, openClient, openFinding, openNode, openVerify, type Ctx } from './Sheets';

const pathFor = (hash: string, v: string) => `/report/${hash}${v === 'overview' ? '' : `/${v}`}`;

const Section = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section className="panel" aria-labelledby={id}>
    <h2 className="panel__title" id={id}>{title}</h2>
    {children}
  </section>
);
const PanelHead = ({ id, title }: { id: string; title: string }) => (
  <div className="panel__head">
    <h2 className="panel__title" id={id}>{title}</h2>
  </div>
);
const StateInline = ({ art, title, text }: { art: string; title: string; text: string }) => (
  <div className="state state--inline">
    <div className="state__art" aria-hidden="true"><Icon name={art} /></div>
    <p className="state__title">{title}</p>
    <p className="state__text">{text}</p>
  </div>
);
const MoreLink = ({ hash, view, label }: { hash: string; view: string; label: string }) => (
  <Link className="more-link" to={pathFor(hash, view)}>{label}<span aria-hidden="true"> →</span></Link>
);

function RulesList({ checks, compact }: { checks: any[]; compact?: boolean }) {
  return (
    <ul className="rules">
      {checks.map((c) => {
        const tx = checkText(c);
        return (
          <li key={c.id} className={`rule ${c.ok ? 'is-ok' : 'is-fail'}`}>
            <span className="rule__mark" aria-hidden="true">{c.ok ? '✓' : '✕'}</span>
            <div className="rule__body">
              <p className="rule__label">{tx.label}<span className="aud-visually-hidden">{` (${c.ok ? t('rules.pass') : t('rules.fail')})`}</span></p>
              {compact ? null : <p className="rule__detail">{tx.detail}</p>}
              {c.pct !== undefined ? <Meter pct={c.pct} limit={c.min ?? c.max} bad={!c.ok} label={tx.detail} /> : null}
            </div>
            <p className="rule__value"><strong>{c.value}</strong><span>{`${c.op} ${c.limit}`}</span></p>
          </li>
        );
      })}
    </ul>
  );
}

function FindingsPanel({ c }: { c: Ctx }) {
  const list = [...c.R.findings].sort((a: any, b: any) => (SEVERITY_ORDER as any)[a.severity] - (SEVERITY_ORDER as any)[b.severity]);
  if (!list.length) return <Section id="ov-findings" title={t('report.findings.title')}><StateInline art="cuervo" title={t('report.findings.emptyTitle')} text={t('report.findings.emptyText')} /></Section>;
  return (
    <Section id="ov-findings" title={t('report.findings.title')}>
      <ul className="findings-list">
        {list.map((f: any, i: number) => {
          const tx = findingText(f, c.R);
          return (
            <li key={i}>
              <button type="button" className={`finding-row sev-${f.severity}`} data-kind={f.kind} onClick={() => openFinding(c, f)} aria-haspopup="dialog">
                <span className="finding-row__sev">{t(`severity.${f.severity}`)}</span>
                <span className="finding-row__body"><strong>{tx.title}</strong><span>{tx.text}</span></span>
                <span className="finding-row__go" aria-hidden="true">›</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

const GraphLegend = () => (
  <ul className="legend legend--graph">
    {['third', 'linked', 'circular', 'unverified'].map((k) => (<li key={k}><i className={`key c-${k}`} />{classLabel(k)}</li>))}
    <li><i className="key key--loop" />{t('graph.loopKey')}</li>
  </ul>
);

function CertificateCard({ c, reload }: { c: Ctx; reload: (cert: any) => void }) {
  const { R, META } = c;
  const [busy, setBusy] = useState(false);
  const cert = META.cert || { status: 'pending_config' };
  const published = cert.status === 'published';
  const ensName: string | null = META.ens?.name || null;
  const topicId = cert.topicId || META.topicId;
  const status = published ? t('cert.published', { date: fmtDate(cert.publishedAt || R.generatedAt), topic: topicId, seq: cert.sequence }) : cert.status === 'failed' ? t('cert.failed') : META.hcsConfigured ? t('cert.notRecorded') : t('cert.pendingConfig');

  async function record() {
    setBusy(true);
    const res = await api(`/api/reports/${R.integrity.hash}/publish`, { method: 'POST' });
    if (res.data?.certificate?.status === 'published') {
      toast('success', t('cert.recordedToast'), t('cert.recordedToastMsg', { topic: res.data.certificate.topicId, seq: res.data.certificate.sequence }));
      reload(res.data.certificate);
    } else {
      toast('error', t('cert.recordFailed'), t('cert.recordFailedMsg'));
      setBusy(false);
    }
  }
  return (
    <section className="panel cert" data-status={published ? 'published' : 'pending'} aria-labelledby="ov-cert">
      <div className="cert__in">
        {/* SVG generated locally from a validated ID */}
        <div className="cert__rune" aria-hidden="true" dangerouslySetInnerHTML={{ __html: bindrune(R.subject.account, { size: 64, theme: 'dark', caption: false }) }} />
        <div>
          <h2 className="panel__title" id="ov-cert">{t('cert.title')}</h2>
          <p className="cert__flavor">{t('cert.flavor')}</p>
          <p className="cert__status"><span className={`dot ${published ? 'is-ok' : ''}`} aria-hidden="true" />{status}</p>
          <p className="cert__hash">{t('cert.hash')} <Copyable value={R.integrity.hash} shown={`${R.integrity.hash.slice(0, 10)}…${R.integrity.hash.slice(-6)}`} /></p>
          {ensName ? <p className="cert__hash">{t('cert.ens')} <Copyable value={ensName} shown={ensName} /></p> : null}
        </div>
      </div>
      <div className="cert__actions">
        <button type="button" className="aud-btn aud-btn--sm" onClick={() => openVerify(c)}><Icon name="runa-dagaz" />{t('actions.verify')}</button>
        {ensName ? (
          <a className="aud-btn aud-btn--sm aud-btn--ghost" href={`https://sepolia.app.ens.domains/${ensName}`} target="_blank" rel="noopener noreferrer">{t('cert.ensView')}<span className="aud-visually-hidden">{` ${t('common.newTab')}`}</span></a>
        ) : null}
        {published ? (
          <a className="aud-btn aud-btn--sm aud-btn--ghost" href={`https://hashscan.io/${R.network}/topic/${topicId}`} target="_blank" rel="noopener noreferrer">{t('cert.hashscan')}<span className="aud-visually-hidden">{` ${t('common.newTab')}`}</span></a>
        ) : META.hcsConfigured ? (
          <button type="button" className="aud-btn aud-btn--sm aud-btn--ghost" disabled={busy} aria-busy={busy || undefined} onClick={record}><Icon name="sello" />{t('cert.record')}</button>
        ) : null}
      </div>
    </section>
  );
}

function AllFigures({ R }: { R: any }) {
  const m = R.metrics;
  const sym = m.primaryAsset.symbol;
  const F = ({ k, v, neg }: { k: string; v: string; neg?: boolean }) => (<div className={`fig ${neg ? 'is-neg' : ''}`}><dt>{k}</dt><dd>{v}</dd></div>);
  return (
    <details className="disclosure">
      <summary><span>{t('figures.title')}</span><span className="disclosure__hint">{t('figures.hint', { sym })}</span></summary>
      <dl className="figs">
        <F k={t('figures.income')} v={`${fmtNum(m.income, 4)} ${sym}`} />
        <F k={t('figures.third')} v={`${fmtNum(m.incomeThirdParty, 4)} ${sym}`} />
        <F k={t('figures.incomeTx')} v={fmtNum(m.incomeTxCount, 0)} />
        <F k={t('figures.costs')} v={`${fmtNum(m.costs, 4)} ${sym}`} />
        <F k={t('figures.fees')} v={`${fmtNum(m.networkFees, 4)} ${sym}`} />
        <F k={t('figures.margin')} v={`${fmtNum(m.margin, 4)} ${sym}`} neg={m.margin < 0} />
        <F k={t('figures.thirdMargin')} v={`${fmtNum(m.thirdPartyMargin, 4)} ${sym}`} neg={m.thirdPartyMargin < 0} />
        <F k={t('figures.recurring')} v={fmtNum(m.recurringClients, 0)} />
        <F k={t('figures.owner')} v={`${fmtNum(m.ownerContributions, 4)} ${sym}`} />
        {m.otherAssets.map((a: any) => (<F key={a.symbol} k={t('figures.other', { sym: a.symbol })} v={`+${fmtNum(a.income, 6)} / −${fmtNum(a.costs, 6)}`} />))}
      </dl>
    </details>
  );
}

/** Graph preview (link to the full view). */
function GraphPreview({ R, hash, narrow }: { R: any; hash: string; narrow: boolean }) {
  const host = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const a = host.current;
    if (!a) return;
    const gr = renderGraph(buildGraph(R, { max: 6 }), { narrow, interactive: false });
    a.append(gr.svg);
    return () => gr.svg.remove();
  }, [R, narrow]);
  return <Link className="graph-preview" to={pathFor(hash, 'graph')} aria-label={t('report.flow.open')} ref={host as any} />;
}

/** Overview: why, where the money comes from, findings, flow and certificate. */
export function OverviewView({ c, narrow, reload }: { c: Ctx; narrow: boolean; reload: (cert: any) => void }) {
  const { R } = c;
  const hash = R.integrity.hash;
  if (R.verdict.code === 'none') {
    return (
      <>
        <Section id="ov-empty" title={t('report.none.title')}>
          <StateInline art="piedra" title={t('report.none.bonk')} text={t('report.none.text', { days: R.window.days, account: R.subject.account })} />
        </Section>
        <CertificateCard c={c} reload={reload} />
      </>
    );
  }
  const g = buildGraph(R, { max: 6 });
  const checks = ruleChecks(R);
  return (
    <>
      <Section id="ov-why" title={t('report.why.title')}>
        <RulesList checks={R.verdict.code === 'suspect' ? checks.suspect : checks.verified} compact />
        <MoreLink hash={hash} view="method" label={t('report.why.more')} />
      </Section>
      <Section id="ov-money" title={t('report.money.title')}>
        <SplitBar m={R.metrics} />
        <h3 className="panel__sub">{t('report.money.weekly')}</h3>
        <IncomeTimeline r={R} />
      </Section>
      <FindingsPanel c={c} />
      <Section id="ov-flow" title={t('report.flow.title')}>
        <p className="panel__lead">{graphSummary(g)}</p>
        <GraphLegend />
        <GraphPreview R={R} hash={hash} narrow={narrow} />
        <MoreLink hash={hash} view="graph" label={t('report.flow.open')} />
      </Section>
      <CertificateCard c={c} reload={reload} />
      <AllFigures R={R} />
    </>
  );
}

// ---------------------------------------------------------------- grafo
function CounterpartiesPanel({ c }: { c: Ctx }) {
  const { R } = c;
  const sym = R.metrics.primaryAsset.symbol;
  const total = R.metrics.income || 1;
  const rows = [...R.clients].sort((a: any, b: any) => b.income - a.income);
  const heads = [t('table.account'), t('table.class'), t('table.income', { sym }), t('table.payments'), t('table.signal')];
  return (
    <Section id="cp-title" title={t('report.counterparties.title')}>
      <p className="panel__lead">{t('report.counterparties.lead', { count: rows.length })}</p>
      {rows.length ? (
        <table className="rtable">
          <caption className="aud-visually-hidden">{t('report.counterparties.caption', { account: R.subject.account })}</caption>
          <thead><tr>{heads.map((h, i) => (<th key={i} scope="col" className={i === 2 || i === 3 ? 'num' : undefined}>{h}</th>))}</tr></thead>
          <tbody>
            {rows.map((cl: any) => (
              <tr key={cl.account} data-flag={(CLASS_TONE as any)[cl.class] || undefined}>
                <td data-label={t('table.account')}><button type="button" className="linkish aud-mono" onClick={() => openClient(c, cl.account)} aria-haspopup="dialog">{cl.account}</button></td>
                <td data-label={t('table.class')}><ClassChip cls={cl.class} /></td>
                <td className="num" data-label={t('table.income', { sym })}><span className="share"><span className={`share__bar c-${cl.class}`} style={{ width: `${Math.max(2, (100 * cl.income) / total)}%` }} /></span>{fmtNum(cl.income, 4)}</td>
                <td className="num" data-label={t('table.payments')}>{fmtNum(cl.payments, 0)}</td>
                <td className="sig" data-label={t('table.signal')}>{signalText(cl.signals[0] || '')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <StateInline art="cuervo" title={t('report.counterparties.emptyTitle')} text={t('report.counterparties.empty')} />
      )}
    </Section>
  );
}

/** Full graph with zoom and counterparties table (text alternative). */
export function GraphView({ c, narrow }: { c: Ctx; narrow: boolean }) {
  const { R } = c;
  const frame = useRef<HTMLDivElement>(null);
  const handle = useRef<any>(null);
  const g = useMemo(() => buildGraph(R, { max: 12 }), [R]);
  const cRef = useRef(c);
  cRef.current = c;
  useEffect(() => {
    const f = frame.current;
    if (!f) return;
    const gr = renderGraph(g, { narrow, zoom: true, onSelect: (n: any) => openNode(cRef.current, n) });
    handle.current = gr;
    f.style.setProperty('--gh', `${Math.round(gr.height)}px`);
    f.prepend(gr.svg);
    return () => gr.svg.remove();
  }, [g, narrow]);
  return (
    <>
      <section className="panel panel--wide" aria-labelledby="g-title">
        <PanelHead id="g-title" title={t('report.flow.title')} />
        <p className="panel__lead">{graphSummary(g)} {t('graph.hint')}</p>
        <GraphLegend />
        <div className="graph-frame" ref={frame}>
          <div className="graph-tools" role="toolbar" aria-label={t('graph.tools')}>
            <button type="button" className="aud-btn aud-btn--sm aud-btn--icon" aria-label={t('graph.zoomIn')} onClick={() => handle.current?.zoomIn()}>+</button>
            <button type="button" className="aud-btn aud-btn--sm aud-btn--icon" aria-label={t('graph.zoomOut')} onClick={() => handle.current?.zoomOut()}>−</button>
            <button type="button" className="aud-btn aud-btn--sm" onClick={() => handle.current?.reset()}>{t('graph.reset')}</button>
          </div>
        </div>
        {g.hidden ? <p className="panel__lead">{t('graph.hidden', { count: g.hidden })}</p> : null}
      </section>
      <CounterpartiesPanel c={c} />
    </>
  );
}

// ---------------------------------------------------------------- evidencias
const PAGE = 25;

/** Signal without repeating "x402 payment via facilitator…" on every row: summarized as an x402 tag. */
function SigCell({ signal }: { signal: string }) {
  const parts = String(signal || '').split(' · ');
  const x402 = parts.find((p) => p.startsWith('Pago x402'));
  const rest = parts.filter((p) => p !== x402).join(' · ');
  return (
    <>
      {x402 ? <span className="aud-chip aud-chip--info" title={signalText(x402)}>x402</span> : null}
      {x402 && rest ? ' ' : null}
      {signalText(rest)}
    </>
  );
}

/** Full income table with filters, search and sorting. */
export function EvidenceView({ c }: { c: Ctx }) {
  const { R } = c;
  const all: any[] = R.incomeTransactions;
  const sym = R.metrics.primaryAsset.symbol;
  const [cls, setCls] = useState('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('new');
  const [shown, setShown] = useState(PAGE);
  const counts = useMemo(() => all.reduce<Record<string, number>>((a, x) => ((a[x.class] = (a[x.class] || 0) + 1), a), {}), [all]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const ts = (x: any) => Number(x.consensusTimestamp);
    return all
      .filter((x) => (cls === 'all' || x.class === cls) && (!needle || x.counterparty.includes(needle) || x.consensusTimestamp.includes(needle) || (x.transactionId || '').toLowerCase().includes(needle)))
      .sort(sort === 'old' ? (a, b) => ts(a) - ts(b) : sort === 'amount' ? (a, b) => b.amount - a.amount : (a, b) => ts(b) - ts(a));
  }, [all, cls, q, sort]);
  const heads = [t('table.date'), t('table.counterparty'), t('table.amount'), t('table.class'), t('table.signal'), t('table.tx')];
  const status = t('evidence.status', { shown: fmtNum(Math.min(shown, list.length), 0), count: list.length, total: fmtNum(list.length, 0) }) + (R.incomeTransactionsTotal > all.length ? ` ${t('evidence.truncated', { n: fmtNum(all.length, 0), total: fmtNum(R.incomeTransactionsTotal, 0) })}` : '');
  return (
    <section className="panel panel--wide" aria-labelledby="ev-title">
      <PanelHead id="ev-title" title={t('evidence.title')} />
      <p className="panel__lead">{t('evidence.lead', { sym })}</p>
      <div className="toolbar">
        <div className="toolbar__field">
          <label className="aud-label" htmlFor="ev-q">{t('evidence.search')}</label>
          <input className="aud-input" type="search" id="ev-q" placeholder={t('evidence.searchPh')} autoComplete="off" spellCheck={false} value={q} onChange={(e) => (setQ(e.target.value), setShown(PAGE))} />
        </div>
        <div className="toolbar__field toolbar__field--sort">
          <label className="aud-label" htmlFor="ev-sort">{t('evidence.sortLabel')}</label>
          <select className="aud-input select" id="ev-sort" value={sort} onChange={(e) => setSort(e.target.value)}>
            {['new', 'old', 'amount'].map((k) => (<option key={k} value={k}>{t(`evidence.sort.${k}`)}</option>))}
          </select>
        </div>
      </div>
      <div className="chips" role="group" aria-label={t('evidence.filter')}>
        {['all', 'third', 'linked', 'circular', 'unverified', 'unanalyzed'].filter((k) => k === 'all' || counts[k]).map((k) => (
          <button key={k} type="button" className="chip-btn" aria-pressed={cls === k} onClick={() => (setCls(k), setShown(PAGE))}>
            {k === 'all' ? t('evidence.all') : classLabel(k)}<span className="chip-btn__n">{fmtNum(k === 'all' ? all.length : counts[k], 0)}</span>
          </button>
        ))}
      </div>
      <p className="ev-status" role="status" aria-live="polite">{status}</p>
      <table className="rtable rtable--ev">
        <caption className="aud-visually-hidden">{t('evidence.caption', { account: R.subject.account })}</caption>
        <thead><tr>{heads.map((h, i) => (<th key={i} scope="col" className={i === 2 ? 'num' : undefined}>{h}</th>))}</tr></thead>
        <tbody>
          {list.slice(0, shown).map((x, i) => (
            <tr key={`${x.consensusTimestamp}-${i}`} data-flag={(CLASS_TONE as any)[x.class] || undefined}>
              <td className="when" data-label={t('table.date')}>{fmtDateTime(new Date(Number(x.consensusTimestamp) * 1000).toISOString())}</td>
              <td data-label={t('table.counterparty')}><button type="button" className="linkish aud-mono" onClick={() => openClient(c, x.counterparty)} aria-haspopup="dialog">{x.counterparty}</button></td>
              <td className="num" data-label={t('table.amount')}>{`+${fmtNum(x.amount, 6)} ${x.asset === 'HBAR' ? 'ℏ' : x.asset}`}</td>
              <td data-label={t('table.class')}><ClassChip cls={x.class} /></td>
              <td className="sig" data-label={t('table.signal')}><SigCell signal={x.signal} /></td>
              <td className="txc" data-label={t('table.tx')}><ExtLink href={x.url} className="aud-link tx-link">{t('evidence.open')}</ExtLink></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div hidden={list.length > 0}><StateInline art="cuervo" title={t('evidence.emptyTitle')} text={t('evidence.empty')} /></div>
      <p className="more-row"><button type="button" className="aud-btn aud-btn--sm" hidden={shown >= list.length} onClick={() => setShown((s) => s + PAGE * 2)}>{t('evidence.more')}</button></p>
    </section>
  );
}

// ---------------------------------------------------------------- method
/** Applied rules, detected owners, thresholds, limits and technical data. */
export function MethodView({ c }: { c: Ctx }) {
  const { R } = c;
  const th = R.thresholds;
  const checks = ruleChecks(R);
  const KV = ({ k, children }: { k: string; children: ReactNode }) => (<><dt>{k}</dt><dd>{children}</dd></>);
  return (
    <>
      <Section id="m-rules" title={t('method.rules')}>
        <p className="panel__lead">{t('method.rulesLead')}</p>
        <h3 className="panel__sub">{t('method.suspectRules')}</h3>
        <RulesList checks={checks.suspect} />
        <h3 className="panel__sub">{t('method.verifiedRules')}</h3>
        <RulesList checks={checks.verified} />
      </Section>
      <Section id="m-owner" title={t('method.owners')}>
        {R.owners.detected.length ? (
          <ul className="plain-list">{R.owners.detected.map((o: any) => (<li key={o.account}><ExtLink href={o.url} className="aud-link aud-mono">{o.account}</ExtLink>{' — '}{ownerText(o)}</li>))}</ul>
        ) : (
          <p className="panel__lead">{t('method.noOwners')}</p>
        )}
      </Section>
      <Section id="m-th" title={t('method.thresholds')}>
        <dl className="kv2">
          <KV k={t('method.th.window')}>{t('method.th.days', { n: th.windowDays })}</KV>
          <KV k={t('method.th.hops')}>{fmtNum(th.maxHops, 0)}</KV>
          <KV k={t('method.th.noHistory')}>{t('method.th.noHistoryV', { n: th.signals.noHistoryMaxCounterparties, d: th.signals.noHistoryMaxAgeDaysBeforeFirstPayment })}</KV>
          <KV k={t('method.th.recurring')}>{t('method.th.recurringV', { n: th.signals.recurringMinPayments })}</KV>
          <KV k={t('method.th.hub')}>{t('method.th.hubV', { n: th.signals.hubMinDistinctRecipients })}</KV>
          <KV k={t('method.th.requests')}>{fmtNum(R.limits.mirrorRequests, 0)}</KV>
        </dl>
      </Section>
      <Section id="m-lim" title={t('method.limits')}>
        <ul className="plain-list">{limitNotes(R).map((n: string, i: number) => (<li key={i}>{n}</li>))}</ul>
      </Section>
      <Section id="m-tech" title={t('method.tech')}>
        <dl className="kv2">
          <KV k={t('method.techK.engine')}>{`${R.engineVersion} · ${R.methodologyVersion || '—'}`}</KV>
          <KV k={t('method.techK.network')}>{R.network}</KV>
          <KV k={t('method.techK.issued')}>{fmtDateTime(R.generatedAt)}</KV>
          <KV k={t('method.techK.window')}>{`${fmtDate(R.window.from)} → ${fmtDate(R.window.to)}`}</KV>
          <KV k={t('method.techK.hash')}><Copyable value={R.integrity.hash} shown={`${R.integrity.hash.slice(0, 12)}…${R.integrity.hash.slice(-8)}`} /></KV>
        </dl>
        <p className="disclaimer">{t('method.disclaimer')} <Link className="aud-link" to="/methodology">{t('method.full')}</Link>.</p>
      </Section>
    </>
  );
}
