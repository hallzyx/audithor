import type { ReactElement } from 'react';
// Own SVG charts (no libraries): stacked bar, score meter, concentration and time series.
// Each chart carries role="img" + an aria-label with the same information as text.
import { fmtDate, fmtNum, fmtPct, t } from '../lib/i18n';

export const CLASSES = ['third', 'linked', 'circular', 'unverified', 'unanalyzed'] as const;

/** Income split by class: third parties / linked / circular / insufficient evidence. */
export function SplitBar({ m, legend = true }: { m: any; legend?: boolean }) {
  const parts = ([
    ['third', m.pct.third],
    ['linked', m.pct.linkedOnly ?? Math.max(0, m.pct.linked - m.pct.circular)],
    ['circular', m.pct.circular],
    ['unverified', m.pct.insufficient],
  ] as Array<[string, number]>).filter(([, v]) => v > 0);
  const label = parts.map(([k, v]) => `${t(`class.${k}`)} ${fmtPct(v)}`).join(', ');
  return (
    <div className="split">
      <div className="split__bar" role="img" aria-label={t('charts.splitLabel', { parts: label })}>
        {parts.map(([k, v]) => (
          <span key={k} className={`split__seg c-${k}`} style={{ flexBasis: `${v}%` }} />
        ))}
      </div>
      {legend ? (
        <ul className="legend" aria-hidden="true">
          {parts.map(([k, v]) => (
            <li key={k}>
              <i className={`key c-${k}`} />
              {t(`class.${k}`)} <strong>{fmtPct(v)}</strong>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Semicircular 0-100 score meter. */
export function ScoreGauge({ score, code }: { score: number | null; code: string }) {
  const len = Math.PI * 34;
  const v = Math.max(0, Math.min(100, score ?? 0));
  return (
    <svg className={`gauge v-${code}`} viewBox="0 0 84 50" role="img" aria-label={t('charts.scoreLabel', { score: score ?? '—' })}>
      <path d="M8 44 A34 34 0 0 1 76 44" className="gauge__track" strokeDasharray={`${len}`} />
      <path d="M8 44 A34 34 0 0 1 76 44" className="gauge__fill" strokeDasharray={`${(len * v) / 100} ${len}`} />
    </svg>
  );
}

/** Horizontal bar with a threshold marker (largest-client concentration, rules). */
export function Meter({ pct, limit, bad = false, label }: { pct: number; limit?: number | null; bad?: boolean; label?: string }) {
  return (
    <div className={`meter ${bad ? 'is-bad' : ''}`} role="img" aria-label={label}>
      <span className="meter__fill" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
      {limit != null ? <span className="meter__limit" style={{ left: `${limit}%` }} /> : null}
    </div>
  );
}

/** Income over time (weekly bars stacked by class). Uses the report's income rows. */
export function IncomeTimeline({ r }: { r: any }) {
  const rows = r.incomeTransactions.filter((x: any) => x.asset === r.metrics.primaryAsset.symbol);
  const from = Date.parse(r.window.from);
  const to = Date.parse(r.window.to);
  const WEEK = 7 * 864e5;
  const n = Math.max(1, Math.ceil((to - from) / WEEK));
  const buckets: Array<Record<string, number>> = Array.from({ length: n }, () => Object.fromEntries(CLASSES.map((c) => [c, 0])));
  for (const x of rows) {
    const i = Math.min(n - 1, Math.max(0, Math.floor((Number(x.consensusTimestamp) * 1000 - from) / WEEK)));
    buckets[i][x.class] += x.amount;
  }
  const totals = buckets.map((b) => CLASSES.reduce((s, c) => s + b[c], 0));
  const max = Math.max(...totals, 1e-12);
  const W = 100;
  const H = 40;
  const bw = W / n;
  const rects: ReactElement[] = [];
  buckets.forEach((b, i) => {
    let y = H;
    for (const c of CLASSES) {
      if (!b[c]) continue;
      const h = Math.max(1.2, (b[c] / max) * (H - 2));
      y -= h;
      rects.push(<rect key={`${i}-${c}`} x={(i * bw + bw * 0.15).toFixed(2)} y={y.toFixed(2)} width={(bw * 0.7).toFixed(2)} height={h.toFixed(2)} className={`f-${c}`} />);
    }
  });
  const active = totals.filter((v) => v > 0).length;
  const peak = totals.indexOf(Math.max(...totals));
  const sym = r.metrics.primaryAsset.symbol;
  const label = t('charts.timelineLabel', { weeks: n, active, peak: fmtDate(new Date(from + peak * WEEK).toISOString()), amount: `${fmtNum(totals[peak], 4)} ${sym}` });
  return (
    <figure className="timeline">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label}>
        <line x1={0} x2={W} y1={H - 0.25} y2={H - 0.25} className="timeline__axis" />
        <g>{rects}</g>
      </svg>
      <figcaption className="timeline__axis-labels" aria-hidden="true">
        <span>{fmtDate(r.window.from, { month: 'short', day: 'numeric' })}</span>
        <span>{fmtDate(r.window.to, { month: 'short', day: 'numeric' })}</span>
      </figcaption>
    </figure>
  );
}
