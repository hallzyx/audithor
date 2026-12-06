import { verdictBadge } from '../../../../brand/components/badge.js';
import { bindrune } from '../../../../brand/bindrune/bindrune.js';
import { Icon } from '../../components/Icon';
import { CLOSE, FLOWS, PIPELINE, RESULTS, STACK, STACK_RUNE_CAPTION, VERDICTS, type Visual } from './slides';

// badge.js has no type declarations and its inferred parameter type omits `pct`.
const badge = verdictBadge as (o: { verdict: string; pct?: number; name?: string }) => string;

/** Arrow marker shared by the flow diagrams. */
function Marker({ id, color }: { id: string; color: string }) {
  return (
    <marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 10 5 0 10z" fill={color} />
    </marker>
  );
}

/** Chamfered "stone" node (brand shape: cut corners). */
function StoneNode({ x, y, w = 220, h = 84, label, tone }: { x: number; y: number; w?: number; h?: number; label: string; tone: 'copper' | 'verified' | 'suspect' | 'muted' }) {
  const c = 12;
  const d = `M${x - w / 2 + c} ${y - h / 2}H${x + w / 2}V${y + h / 2 - c}L${x + w / 2 - c} ${y + h / 2}H${x - w / 2}V${y - h / 2 + c}z`;
  return (
    <g className={`ppt-node ppt-node--${tone}`}>
      <path d={d} />
      <text x={x} y={y + 11} textAnchor="middle">{label}</text>
    </g>
  );
}

/** Slide 1: one agent about to pay another. */
function Hook() {
  return (
    <div className="ppt-hook">
      <svg viewBox="0 0 1200 300" role="img" aria-label="Your agent is about to pay another agent and asks whether it should.">
        <defs>
          <Marker id="ppt-m-copper" color="var(--aud-accent)" />
        </defs>
        <StoneNode x={190} y={150} w={300} h={110} label="Your agent" tone="muted" />
        <StoneNode x={1010} y={150} w={300} h={110} label="Other agent" tone="muted" />
        <path className="ppt-wire ppt-wire--copper" d="M350 150H840" markerEnd="url(#ppt-m-copper)" />
        <text className="ppt-wire-label" x={600} y={252} textAnchor="middle">pay in HBAR?</text>
        <g className="ppt-ask">
          <circle cx={600} cy={150} r={46} />
          <text x={600} y={168} textAnchor="middle">?</text>
        </g>
      </svg>
    </div>
  );
}

/** Slide 2: circular flow vs third-party income. */
function Flows() {
  const C = FLOWS.circular;
  const T = FLOWS.third;
  return (
    <div className="ppt-flows">
      <figure className="ppt-panel ppt-panel--suspect">
        <figcaption>
          <span className="ppt-panel__label">{C.label}</span>
          <span className="ppt-panel__cap">{C.caption}</span>
        </figcaption>
        <svg viewBox="0 0 720 440" role="img" aria-label={`${C.label}: ${C.owner} funds a wallet, the wallet pays the ${C.agent}, and the money goes back to the ${C.owner}.`}>
          <defs>
            <Marker id="ppt-m-suspect" color="var(--aud-suspect)" />
          </defs>
          <StoneNode x={360} y={70} w={240} label={C.owner} tone="suspect" />
          <StoneNode x={150} y={350} w={260} label="Wallet" tone="muted" />
          <StoneNode x={570} y={350} w={240} label={C.agent} tone="muted" />
          <path className="ppt-wire ppt-wire--suspect ppt-wire--loop" d="M270 112Q170 190 160 300" markerEnd="url(#ppt-m-suspect)" />
          <path className="ppt-wire ppt-wire--suspect ppt-wire--loop" d="M290 350H440" markerEnd="url(#ppt-m-suspect)" />
          <path className="ppt-wire ppt-wire--suspect ppt-wire--loop" d="M580 300Q560 190 455 112" markerEnd="url(#ppt-m-suspect)" />
          <text className="ppt-wire-label" x={360} y={250} textAnchor="middle">same money, again</text>
        </svg>
      </figure>
      <figure className="ppt-panel ppt-panel--verified">
        <figcaption>
          <span className="ppt-panel__label">{T.label}</span>
          <span className="ppt-panel__cap">{T.caption}</span>
        </figcaption>
        <svg viewBox="0 0 720 440" role="img" aria-label={`${T.label}: ${T.clients.join(', ')} each pay the ${T.agent} independently.`}>
          <defs>
            <Marker id="ppt-m-verified" color="var(--aud-verified)" />
          </defs>
          {T.clients.map((name, i) => (
            <StoneNode key={name} x={150} y={80 + i * 140} w={240} label={name} tone="verified" />
          ))}
          <StoneNode x={570} y={220} w={240} label={T.agent} tone="muted" />
          {[80, 220, 360].map((y) => (
            <path key={y} className="ppt-wire ppt-wire--verified" d={`M272 ${y}C360 ${y} 360 220 440 220`} markerEnd="url(#ppt-m-verified)" />
          ))}
        </svg>
      </figure>
    </div>
  );
}

/** Slide 3: read → measure → judge, and the possible verdicts. */
function Pipeline() {
  return (
    <div className="ppt-pipeline">
      <ol className="ppt-steps">
        {PIPELINE.map((s, i) => (
          <li key={s.title} className="ppt-step">
            <span className="ppt-step__n" aria-hidden="true">{i + 1}</span>
            <Icon name={s.icon} className="aud-icon ppt-step__icon" />
            <span className="ppt-step__title">{s.title}</span>
            <span className="ppt-step__detail">{s.detail}</span>
          </li>
        ))}
      </ol>
      <ul className="ppt-verdicts" aria-label="Possible verdicts">
        {VERDICTS.map((v) => (
          <li key={v.tone} className="ppt-verdict" data-tone={v.tone}>
            <span className="ppt-verdict__dot" aria-hidden="true" />
            {v.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Slide 4: the two real demo results. */
function Results() {
  return (
    <div className="ppt-results">
      {RESULTS.map((r) => {
        const pct = r.circularPct ?? r.thirdPct ?? 0;
        const barLabel = r.circularPct != null ? `${r.circularPct} % circular` : `${r.thirdPct} % third parties`;
        return (
          <article key={r.verdict} className="ppt-result" data-tone={r.verdict}>
            <p className="ppt-result__who">{r.who}</p>
            <p className="ppt-result__verdict">{r.label}</p>
            <p className="ppt-result__score">
              <span className="ppt-result__num">{r.score}</span>
              <span className="ppt-result__of">/ 100</span>
            </p>
            <div className="ppt-meter" role="img" aria-label={barLabel}>
              <span className="ppt-meter__fill" style={{ width: `${pct}%` }} />
            </div>
            <p className="ppt-result__fact">{r.fact}</p>
            <div
              className="ppt-result__badge"
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: badge({ verdict: r.verdict, pct: r.thirdPct }) }}
            />
          </article>
        );
      })}
    </div>
  );
}

/** Slide 5: HCS, ENS, x402, MCP. */
function Stack() {
  return (
    <div className="ppt-stack-wrap">
      <ul className="ppt-stack">
        {STACK.map((s) => (
          <li key={s.name} className="ppt-tile">
            <Icon name={s.icon} className="aud-icon ppt-tile__icon" />
            <span className="ppt-tile__name">{s.name}</span>
            <span className="ppt-tile__what">{s.what}</span>
            <code className="ppt-tile__mono">{s.mono}</code>
          </li>
        ))}
      </ul>
      <figure className="ppt-stack__rune">
        <div aria-hidden="true" dangerouslySetInnerHTML={{ __html: bindrune('0.0.12345', { size: 150, theme: 'dark', caption: false }) }} />
        <figcaption>{STACK_RUNE_CAPTION}</figcaption>
      </figure>
    </div>
  );
}

/** Slide 6: closing line into the demo video. */
function Close() {
  return (
    <div className="ppt-close">
      <img className="ppt-close__logo" src="/brand/logo/audithor-lockup-h-on-dark.svg" alt="Audithor" width={560} height={112} />
      <p className="ppt-close__cta">
        <span aria-hidden="true">▶</span> {CLOSE.cta}
      </p>
    </div>
  );
}

export function SlideVisual({ visual }: { visual: Visual }) {
  switch (visual) {
    case 'hook':
      return <Hook />;
    case 'flows':
      return <Flows />;
    case 'pipeline':
      return <Pipeline />;
    case 'results':
      return <Results />;
    case 'stack':
      return <Stack />;
    case 'close':
      return <Close />;
  }
}
