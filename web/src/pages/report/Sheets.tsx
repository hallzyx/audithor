// Modals (verify, share, download, re-audit, more) and drawers (counterparty, node, finding) of the report.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import type { SheetSpec } from '../../components/Sheet';
import { Copyable, CopyButton, ExtLink } from '../../components/Ui';
import { api, apiErrorText } from '../../lib/api';
import { fmtDate, fmtDateTime, fmtNum, fmtPct, t } from '../../lib/i18n';
import { CLASS_TONE, classLabel, findingText, ownerText, signalText, verdictSentence } from '../../lib/reportText';
import { VERDICT_META, verdictLabel } from '../../lib/verdict';

/** Report context needed by the modals and drawers. */
export interface Ctx {
  R: any;
  META: any;
  open: (s: SheetSpec | null) => void;
}

export const hs = (R: any, kind: string, id: string) => `https://hashscan.io/${R.network}/${kind}/${id}`;
const isoOf = (ts: string | number) => new Date(Number(ts) * 1000).toISOString();

/** Counterparty class chip. */
export function ClassChip({ cls }: { cls: string }) {
  const tone = (CLASS_TONE as any)[cls];
  return <span className={`aud-chip ${tone ? `aud-chip--${tone} aud-chip--dot` : ''}`}>{classLabel(cls)}</span>;
}

const FactList = ({ pairs }: { pairs: Array<[string, ReactNode] | null> }) => (
  <dl className="facts">
    {(pairs.filter(Boolean) as Array<[string, ReactNode]>).map(([k, v], i) => (
      <div key={i}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);

function PathChain({ R, path }: { R: any; path: string[] }) {
  return (
    <ol className="chain" aria-label={t('drawer.path')}>
      {path.map((p, i) => (
        <li key={i} className={p === R.subject.account ? 'is-agent' : ''}>{p}</li>
      ))}
    </ol>
  );
}

function TxList({ R, list }: { R: any; list: any[] }) {
  if (!list.length) return null;
  return (
    <ul className="tx-list">
      {list.slice(0, 10).map((x, i) => (
        <li key={i}>
          <span>{fmtDateTime(isoOf(x.consensusTimestamp))}</span>
          <span className="num">{`+${fmtNum(x.amount, 6)} ${x.asset === 'HBAR' ? 'ℏ' : x.asset}`}</span>
          <ExtLink href={x.url}>{t('evidence.open')}</ExtLink>
        </li>
      ))}
    </ul>
  );
}

const Linkish = ({ children, onClick, haspopup = true }: { children: ReactNode; onClick: () => void; haspopup?: boolean }) => (
  <button type="button" className="linkish aud-mono" onClick={onClick} aria-haspopup={haspopup ? 'dialog' : undefined}>
    {children}
  </button>
);

// ---------------------------------------------------------------- cajones
/** Counterparty (client) drawer. */
export function openClient(c: Ctx, account: string) {
  const { R } = c;
  const cl = R.clients.find((k: any) => k.account === account);
  const sym = R.metrics.primaryAsset.symbol;
  const txs = R.incomeTransactions.filter((x: any) => x.counterparty === account);
  if (!cl) {
    return c.open({ kind: 'drawer', label: t('drawer.counterparty'), title: account, body: <div><p>{t('drawer.unknown')}</p><TxList R={R} list={txs} /></div>, actions: <ExtLink href={hs(R, 'account', account)} className="aud-btn aud-btn--primary">{t('drawer.hashscan')}</ExtLink> });
  }
  const share = R.metrics.income ? (100 * cl.income) / R.metrics.income : 0;
  const ts = (s?: string) => (s ? fmtDate(isoOf(s)) : '—');
  c.open({
    kind: 'drawer',
    label: t('drawer.counterparty'),
    title: cl.account,
    body: (
      <div className="drawer-body">
        <p><ClassChip cls={cl.class} />{cl.recurring ? <span className="aud-chip">{t('drawer.recurring')}</span> : null}</p>
        <FactList pairs={[[t('drawer.paid'), `${fmtNum(cl.income, 4)} ${sym} · ${fmtPct(Math.round(share * 10) / 10)}`], [t('drawer.payments'), fmtNum(cl.payments, 0)], [t('drawer.first'), ts(cl.firstPayment)], [t('drawer.last'), ts(cl.lastPayment)]]} />
        {cl.signals.length ? <div><h3 className="drawer-h">{t('drawer.signals')}</h3><ul className="plain-list">{cl.signals.map((s: string, i: number) => (<li key={i}>{signalText(s)}</li>))}</ul></div> : null}
        {cl.path ? <div><h3 className="drawer-h">{t('drawer.path')}</h3><PathChain R={R} path={cl.path} /></div> : null}
        {txs.length ? <div><h3 className="drawer-h">{t('drawer.txs', { count: txs.length })}</h3><TxList R={R} list={txs} /></div> : null}
      </div>
    ),
    actions: <ExtLink href={hs(R, 'account', cl.account)} className="aud-btn aud-btn--primary">{t('drawer.hashscan')}</ExtLink>,
  });
}

/** Graph node drawer (agent, client, owner, origin or "more" group). */
export function openNode(c: Ctx, n: any) {
  const { R } = c;
  if (!n) return;
  if (n.kind === 'client') return openClient(c, n.id);
  if (n.kind === 'agent') {
    return c.open({
      kind: 'drawer',
      label: t('graph.agent'),
      title: n.id,
      body: (
        <div className="drawer-body">
          <p><span className={`aud-chip aud-chip--${VERDICT_META[R.verdict.code].chip}`}>{verdictLabel(R.verdict.code)}</span></p>
          <p>{verdictSentence(R)}</p>
          <FactList pairs={[[t('kpi.clients'), fmtNum(R.metrics.uniqueClients, 0)], [t('figures.income'), `${fmtNum(R.metrics.income, 4)} ${R.metrics.primaryAsset.symbol}`]]} />
        </div>
      ),
      actions: <ExtLink href={R.subject.url} className="aud-btn aud-btn--primary">{t('drawer.hashscan')}</ExtLink>,
    });
  }
  if (n.kind === 'more') {
    const rest = [...R.clients].sort((a: any, b: any) => b.income - a.income).slice(12);
    return c.open({
      kind: 'drawer',
      label: t('drawer.group'),
      title: t('graph.more', { count: n.count }),
      body: <ul className="plain-list">{rest.map((cl: any) => (<li key={cl.account}><Linkish haspopup={false} onClick={() => openClient(c, cl.account)}>{cl.account}</Linkish>{' · '}{classLabel(cl.class)}{' · '}{fmtNum(cl.income, 4)}</li>))}</ul>,
    });
  }
  const via = R.clients.filter((cl: any) => cl.path?.includes(n.id));
  c.open({
    kind: 'drawer',
    label: n.kind === 'owner' ? t('graph.owner') : t('graph.source'),
    title: n.id,
    body: (
      <div className="drawer-body">
        <p>{n.kind === 'owner' && n.owner ? ownerText(n.owner) : t('drawer.sourceText', { cls: classLabel(n.cls).toLowerCase() })}</p>
        {via.length ? <div><h3 className="drawer-h">{t('drawer.reaches')}</h3>{via.map((cl: any, i: number) => (<PathChain key={i} R={R} path={cl.path} />))}</div> : null}
      </div>
    ),
    actions: <ExtLink href={hs(R, 'account', n.id)} className="aud-btn aud-btn--primary">{t('drawer.hashscan')}</ExtLink>,
  });
}

/** Finding drawer (evidence, not accusation). */
export function openFinding(c: Ctx, f: any) {
  const { R } = c;
  const tx = findingText(f, R);
  c.open({
    kind: 'drawer',
    label: t(`severity.${f.severity}`),
    title: tx.title,
    body: (
      <div className="drawer-body">
        <p>{tx.text}</p>
        {f.accounts.length ? (
          <div>
            <h3 className="drawer-h">{t('drawer.accounts', { count: f.accounts.length })}</h3>
            <ul className="plain-list">
              {f.accounts.slice(0, 12).map((a: any) => (
                <li key={a.account}>
                  <Linkish onClick={() => openClient(c, a.account)}>{a.account}</Linkish>
                  {a.signal ? <span className="aud-muted">{` · ${signalText(a.signal)}`}</span> : null}
                  {a.path ? <PathChain R={R} path={a.path} /> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {f.evidence.length ? <div><h3 className="drawer-h">{t('drawer.evidence', { count: f.evidence.length })}</h3><ul className="tx-list">{f.evidence.map((e: any, i: number) => (<li key={i}><ExtLink href={e.url} className="aud-link aud-mono">{e.consensusTimestamp}</ExtLink></li>))}</ul></div> : null}
        <p className="aud-muted small">{t('drawer.ethics')}</p>
      </div>
    ),
  });
}

// ---------------------------------------------------------------- modales
/** "Verify" modal (steps + CLI command). */
export function openVerify(c: Ctx) {
  const { R, META } = c;
  const cert = META.cert || {};
  const published = cert.status === 'published';
  const topicId = cert.topicId || META.topicId;
  const cmd = published ? `npm run verify -- --topic ${topicId} --seq ${cert.sequence}` : `curl -s ${location.origin}/api/reports/${R.integrity.hash} | sha256sum`;
  c.open({
    kind: 'modal',
    title: t('verifyModal.title'),
    subtitle: t('verifyModal.sub'),
    body: (
      <div className="modal-body">
        <ol className="steps-v">
          <li className="is-done"><strong>{t('verifyModal.s1')}</strong><span>{t('verifyModal.s1d')}</span></li>
          <li className={published ? 'is-done' : 'is-pending'}><strong>{t('verifyModal.s2')}</strong><span>{published ? t('verifyModal.s2ok', { topic: topicId, seq: cert.sequence }) : t('verifyModal.s2no')}</span></li>
          <li><strong>{t('verifyModal.s3')}</strong><span>{t('verifyModal.s3d')}</span></li>
        </ol>
        <details className="disclosure disclosure--flat">
          <summary>{t('verifyModal.cli')}</summary>
          <pre className="code">{cmd}</pre>
          <CopyButton value={cmd} />
        </details>
      </div>
    ),
    actions: (
      <>
        <a className="aud-btn aud-btn--primary" href={published ? `/verify?topic=${topicId}&seq=${cert.sequence}` : `/verify?hash=${R.integrity.hash}`}>
          <Icon name="runa-dagaz" />{t('verifyModal.go')}
        </a>
        {published ? <ExtLink href={hs(R, 'topic', topicId)} className="aud-btn aud-btn--ghost">{t('cert.hashscan')}</ExtLink> : null}
      </>
    ),
  });
}

/** "Share" modal (link, badge, Markdown). */
export function openShare(c: Ctx) {
  const { R } = c;
  const url = `${location.origin}/report/${R.integrity.hash}`;
  const badge = `${location.origin}/badge/${R.subject.account}.svg`;
  const md = `[![Audithor](${badge})](${url})`;
  c.open({
    kind: 'modal',
    title: t('shareModal.title'),
    subtitle: t('shareModal.sub'),
    body: (
      <div className="modal-body">
        <label className="aud-label" htmlFor="share-url">{t('shareModal.link')}</label>
        <div className="copy-row"><input className="aud-input" id="share-url" readOnly value={url} /><CopyButton value={url} text={t('common.copy')} className="aud-btn aud-btn--primary" /></div>
        <p className="aud-label">{t('shareModal.badge')}</p>
        <div className="badge-prev"><img src={badge} alt={t('shareModal.badgeAlt', { verdict: verdictLabel(R.verdict.code) })} height={28} /></div>
        <label className="aud-label" htmlFor="share-md">{t('shareModal.markdown')}</label>
        <div className="copy-row"><input className="aud-input aud-mono" id="share-md" readOnly value={md} /><CopyButton value={md} /></div>
      </div>
    ),
  });
}

/** "Download JSON" modal. */
export function openDownload(c: Ctx) {
  const { R } = c;
  const name = `audithor-${R.subject.account}-${R.integrity.hash.slice(0, 8)}.json`;
  const size = new Blob([JSON.stringify(R)]).size;
  c.open({
    kind: 'modal',
    title: t('downloadModal.title'),
    subtitle: t('downloadModal.sub'),
    body: <div className="modal-body"><FactList pairs={[[t('downloadModal.file'), <span className="aud-mono">{name}</span>], [t('downloadModal.size'), `${fmtNum(size / 1024, 1)} KB`], [t('cert.hash'), <Copyable value={R.integrity.hash} shown={`${R.integrity.hash.slice(0, 12)}…`} />]]} /></div>,
    actions: <a className="aud-btn aud-btn--primary" href={`/api/reports/${R.integrity.hash}`} download={name}><Icon name="runa-ansuz" />{t('downloadModal.go')}</a>,
  });
}

/** "More" sheet (mobile). */
export function openMore(c: Ctx) {
  c.open({
    kind: 'modal',
    title: t('actions.more'),
    body: (
      <div className="menu-list">
        <button type="button" onClick={() => openDownload(c)}><Icon name="runa-ansuz" />{t('actions.download')}</button>
        <button type="button" onClick={() => openReaudit(c)}><Icon name="martillo" />{t('actions.reaudit')}</button>
        <a href="/methodology"><Icon name="balanza" />{t('nav.method')}</a>
      </div>
    ),
  });
}

const STAGES = ['read', 'trace', 'verdict', 'stone'];

/** State shared between the dialog body and its action button (which lives in the footer). */
interface ReauditState { go: () => void; busy: boolean }
function makeStore() {
  let state: ReauditState = { go: () => undefined, busy: false };
  const subs = new Set<() => void>();
  return {
    get: () => state,
    set(p: Partial<ReauditState>) {
      state = { ...state, ...p };
      subs.forEach((f) => f());
    },
    subscribe: (f: () => void) => (subs.add(f), () => subs.delete(f)),
  };
}
type Store = ReturnType<typeof makeStore>;

function ReauditBody({ R, store }: { R: any; store: Store }) {
  const [consent, setConsent] = useState(false);
  const [listed, setListed] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [i, setI] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const consentRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => clearInterval(timer.current), []);

  async function go() {
    setErr('');
    if (!consent) {
      setErr(t('errors.consent_required.msg'));
      consentRef.current?.focus();
      return;
    }
    setBusy(true);
    // Visual stages: they advance over time but the last one is only marked on receiving the real response.
    let k = 0;
    setI(0);
    timer.current = setInterval(() => k < STAGES.length - 2 && setI(++k), 2500);
    const res = await api('/api/audits', { method: 'POST', body: JSON.stringify({ account: R.subject.account, consent: true, listed }) });
    clearInterval(timer.current);
    if (res.ok && res.data?.hash) {
      setI(STAGES.length);
      sessionStorage.setItem('aud-play', res.data.hash);
      location.href = `/report/${res.data.hash}`;
      return;
    }
    const e = apiErrorText(res);
    setErr(`${e.title}. ${e.msg}`);
    setBusy(false);
  }
  useEffect(() => store.set({ go, busy }));

  return (
    <div className="modal-body">
      <label className="check-row"><input type="checkbox" id="re-consent" ref={consentRef} checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>{t('reaudit.consent')}</span></label>
      <label className="check-row"><input type="checkbox" id="re-listed" checked={listed} onChange={(e) => setListed(e.target.checked)} /><span>{t('reaudit.listed')}</span></label>
      <p className="form-error" role="alert" hidden={!err}>{err}</p>
      <ol className="stages" hidden={!busy}>
        {STAGES.map((s, k) => (
          <li key={s} data-stage={s} data-state={k < i ? 'done' : k === i ? 'active' : 'todo'}><span className="stages__mark" aria-hidden="true" />{t(`stages.${s}`)}</li>
        ))}
      </ol>
      <p className="aud-muted small" hidden={!busy}>{t('stages.note')}</p>
    </div>
  );
}

/** "Re-audit" modal with progress stages. */
export function openReaudit(c: Ctx) {
  const { R } = c;
  const store = makeStore();
  c.open({
    kind: 'modal',
    title: t('reaudit.title'),
    subtitle: t('reaudit.sub', { account: R.subject.account, days: R.thresholds.windowDays }),
    body: <ReauditBody R={R} store={store} />,
    actions: <ReauditGo store={store} />,
  });
}

function ReauditGo({ store }: { store: Store }) {
  const { go, busy } = useSyncExternalStore(store.subscribe, store.get);
  return (
    <button type="button" className="aud-btn aud-btn--primary" disabled={busy} aria-busy={busy || undefined} onClick={() => go()}>
      <Icon name="martillo" />
      <span>{t('reaudit.go')}</span>
    </button>
  );
}
