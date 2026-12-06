// Hall of Stones: scannable list with search and verdict filter. Rows → report.
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { StateBlock, Skeleton } from '../components/Ui';
import { api, apiErrorText, type ApiResult } from '../lib/api';
import { fmtDate, fmtNum, fmtPct, t, useLang } from '../lib/i18n';
import { useTitle } from '../lib/useTitle';
import { VERDICT_META, verdictLabel } from '../lib/verdict';
import { bindrune } from '../../../brand/bindrune/bindrune.js';
import { Link } from 'react-router-dom';

interface Stone {
  hash: string;
  account: string;
  verdict: string;
  score: number | null;
  thirdPct: number;
  generatedAt: string;
  cert?: { status?: string; sequence?: number };
}

/** Hall stone row. */
function StoneRow({ s, rank }: { s: Stone; rank: number }) {
  const meta = VERDICT_META[s.verdict] || VERDICT_META.none;
  const third = s.verdict === 'none' ? null : s.thirdPct;
  // SVG generated locally from a validated ID
  const rune = bindrune(s.account, { size: 48, theme: 'dark', caption: false });
  return (
    <li className="stone-row">
      <span className="stone-row__rank">#{rank}</span>
      <div className="stone-row__rune" aria-hidden="true" dangerouslySetInnerHTML={{ __html: rune }} />
      <div className="stone-row__main">
        <a className="stone-row__acc" href={`/report/${s.hash}`}>
          {s.account}
          <span className="aud-visually-hidden"> · {verdictLabel(s.verdict)}</span>
        </a>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--aud-space-2) var(--aud-space-3)', alignItems: 'center' }}>
          <span className={`aud-chip ${meta.chip ? `aud-chip--${meta.chip}` : ''}`}>
            <Icon name={meta.icon} />
            {verdictLabel(s.verdict)}
          </span>
          {third === null ? (
            <span className="aud-muted small">{t('hall.noIncome')}</span>
          ) : (
            <span className="stone-row__bar">
              <span className="split__bar" role="img" aria-label={t('hall.thirdAria', { pct: fmtPct(third) })}>
                <span className="split__seg c-third" style={{ flexBasis: `${third}%` }} />
              </span>
              <span>{t('hall.third', { pct: fmtPct(third) })}</span>
            </span>
          )}
        </div>
      </div>
      <div className="stone-row__side">
        {s.score == null ? null : (
          <span className="stone-row__score" aria-label={t('charts.scoreLabel', { score: s.score })}>
            {String(s.score)}
            <small>/100</small>
          </span>
        )}
        <span>{fmtDate(s.generatedAt)}</span>
        <span>{s.cert?.status === 'published' ? t('hall.onHedera', { seq: s.cert.sequence }) : t('hall.notRecorded')}</span>
      </div>
    </li>
  );
}

/** "Hall of Stones" page. */
export function Hall() {
  useLang();
  useTitle('titles.hall');
  const [stones, setStones] = useState<Stone[] | null>(null);
  const [failure, setFailure] = useState<ApiResult | null>(null);
  const [verdict, setVerdict] = useState('all');
  const [q, setQ] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    api<{ stones: Stone[] }>('/api/hall').then((res) => {
      if (!live) return;
      if (res.ok) setStones(res.data?.stones || []);
      else setFailure(res);
    });
    return () => {
      live = false;
    };
  }, [tick]);

  const counts = useMemo(() => (stones || []).reduce<Record<string, number>>((a, s) => ((a[s.verdict] = (a[s.verdict] || 0) + 1), a), {}), [stones]);
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (stones || []).map((s, i) => [s, i + 1] as const).filter(([s]) => (verdict === 'all' || s.verdict === verdict) && (!needle || s.account.includes(needle)));
  }, [stones, verdict, q]);

  let body;
  if (failure) {
    const e = apiErrorText(failure);
    body = (
      <StateBlock
        level="h2"
        art="grieta"
        title={e.title}
        text={e.msg}
        actions={
          <button type="button" className="aud-btn aud-btn--primary" onClick={() => (setFailure(null), setStones(null), setTick((n) => n + 1))}>
            {t('common.retry')}
          </button>
        }
      />
    );
  } else if (!stones) {
    body = (
      <Skeleton>
        <div className="skel__row"><div></div><div></div></div>
        <div className="skel__block"></div>
      </Skeleton>
    );
  } else if (!stones.length) {
    body = <StateBlock level="h2" art="piedra" title={t('hall.emptyTitle')} text={t('hall.emptyText')} actions={<Link className="aud-btn aud-btn--primary" to="/#audit-form">{t('common.auditAgent')}</Link>} />;
  } else {
    body = (
      <>
        <div className="hall-tools">
          <div className="chips" role="group" aria-label={t('hall.filter')}>
            {['all', 'verified', 'partial', 'suspect', 'none'].filter((k) => k === 'all' || counts[k]).map((k) => (
              <button key={k} type="button" className="chip-btn" aria-pressed={verdict === k} onClick={() => setVerdict(k)}>
                {k === 'all' ? t('evidence.all') : verdictLabel(k)}
                <span className="chip-btn__n">{fmtNum(k === 'all' ? stones.length : counts[k], 0)}</span>
              </button>
            ))}
          </div>
          <div className="toolbar__field">
            <label className="aud-label" htmlFor="hall-q">{t('hall.search')}</label>
            <input className="aud-input" type="search" id="hall-q" placeholder="0.0.12345" autoComplete="off" spellCheck={false} inputMode="decimal" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <p className="ev-status" role="status">{t('hall.count', { count: rows.length, n: fmtNum(rows.length, 0) })}</p>
        <ol className="stones">
          {rows.map(([s, rank]) => (
            <StoneRow key={s.hash} s={s} rank={rank} />
          ))}
          {!rows.length ? (
            <li>
              <div className="state state--inline">
                <p className="state__title">{t('hall.noMatch')}</p>
                <p className="state__text">{t('hall.noMatchText')}</p>
              </div>
            </li>
          ) : null}
        </ol>
      </>
    );
  }

  return (
    <div className="page">
      <p className="eyebrow"><span>{t('hall.eyebrow')}</span></p>
      <h1 className="page-title">{t('hall.title')}</h1>
      <p className="page-sub">{t('hall.sub')}</p>
      <div aria-live="polite">{body}</div>
      <p className="hall-note">{t('hall.note')}</p>
    </div>
  );
}
