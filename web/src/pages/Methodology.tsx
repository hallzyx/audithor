// Methodology: question, verdict ladder with live thresholds, signals, limits, certificate and API.
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Skeleton } from '../components/Ui';
import { fmtNum, fmtPct, t, useLang } from '../lib/i18n';
import { useTitle } from '../lib/useTitle';

const Section = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section className="panel" id={id} aria-labelledby={`${id}-h`}>
    <h2 className="panel__title" id={`${id}-h`}>{title}</h2>
    {children}
  </section>
);

/** "Methodology" page. */
export function Methodology() {
  useLang();
  useTitle('titles.method');
  const [th, setTh] = useState<any | null | undefined>(undefined);

  useEffect(() => {
    fetch('/api/methodology')
      .then((r) => r.json())
      .then((j) => setTh(j.thresholds))
      .catch(() => setTh(null));
  }, []);
  useEffect(() => {
    if (th !== undefined && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [th]);

  const n = (v: any) => (v == null ? '—' : fmtNum(v, 0));
  const p = (v: any) => (v == null ? '—' : fmtPct(v));
  const v = th?.verdict || {};
  const s = th?.signals || {};
  const [before, em, after] = t('mpage.question').split('*');

  const signals: Array<[string, string, Record<string, any>]> = [
    ['hilo', 'origin', { hops: n(th?.maxHops) }],
    ['rayo', 'circular', {}],
    ['runa-thurisaz', 'owner', {}],
    ['cuervo', 'nohistory', { days: n(s.noHistoryMaxAgeDaysBeforeFirstPayment), n: n(s.noHistoryMaxCounterparties) }],
    ['runa-fehu', 'recurring', { n: n(s.recurringMinPayments) }],
    ['balanza', 'concentration', {}],
    ['pozo', 'margin', {}],
  ];
  const limits: Array<[string, Record<string, any>]> = [
    ['l1', {}],
    ['l2', { n: n(s.hubMinDistinctRecipients) }],
    ['l3', { pages: n(th?.limits?.maxAgentPages), clients: n(th?.limits?.maxClientsTraced) }],
    ['l4', {}],
    ['l5', {}],
  ];

  return (
    <div className="page method-page" style={{ ['--page' as any]: '880px' }}>
      <p className="eyebrow">
        <span>{t('method.eyebrow')}</span>
        <span className="eyebrow__flavor">{t('method.flavor')}</span>
      </p>
      <h1 className="page-title">{t('method.title')}</h1>
      <div id="method-root">
        {th === undefined ? (
          <Skeleton><div className="skel__block"></div></Skeleton>
        ) : (
          <>
            <p className="question">{before}<em>{em || ''}</em>{after || ''}</p>
            <ul className="facts-strip">
              {['public', 'rules', 'declared', 'errors'].map((k) => (<li key={k}>{t(`mpage.facts.${k}`)}</li>))}
            </ul>
            <nav aria-label={t('mpage.toc')}>
              <ul className="toc">
                {[['verdicts', 'mpage.verdicts'], ['signals', 'mpage.signals'], ['limits', 'mpage.limits'], ['certificate', 'mpage.cert'], ['agents', 'mpage.agents']].map(([id, k]) => (
                  <li key={id}><a href={`#${id}`}>{t(k)}</a></li>
                ))}
              </ul>
            </nav>
            <Section id="verdicts" title={t('mpage.verdicts')}>
              <ol className="ladder">
                <li data-v="verified">
                  <h3><Icon name="sello" />{t('verdict.verified.label')}</h3>
                  <ul>
                    <li>{t('mpage.v.third', { pct: p(v.verifiedMinThirdPct) })}</li>
                    <li>{t('mpage.v.clients', { n: n(v.verifiedMinThirdPartyClients) })}</li>
                    <li>{t('mpage.v.top', { pct: p(v.verifiedMaxTopClientPct) })}</li>
                    <li>{t('mpage.v.tx', { n: n(v.minIncomeTx) })}</li>
                  </ul>
                </li>
                <li data-v="partial">
                  <h3><Icon name="grieta" />{t('verdict.partial.label')}</h3>
                  <p>{t('mpage.v.partial')}</p>
                </li>
                <li data-v="suspect">
                  <h3><Icon name="rayo" />{t('verdict.suspect.label')}</h3>
                  <ul>
                    <li>{t('mpage.v.linked', { pct: p(v.suspectMinLinkedPct) })}</li>
                    <li>{t('mpage.v.circular', { pct: p(v.suspectMinCircularPct) })}</li>
                  </ul>
                </li>
              </ol>
              <p className="panel__lead" style={{ marginTop: 'var(--aud-space-4)' }}>{t('mpage.v.none', { days: n(th?.windowDays) })}</p>
              <p className="panel__lead">{t('mpage.v.score', { max: n(th?.score?.concentrationPenaltyMax), from: p(th?.score?.concentrationPenaltyFrom) })}</p>
            </Section>
            <Section id="signals" title={t('mpage.signals')}>
              <ul className="cards">
                {signals.map(([ic, k, prm]) => (
                  <li key={k}>
                    <Icon name={ic} />
                    <strong>{t(`mpage.sig.${k}.name`)}</strong>
                    <span>{t(`mpage.sig.${k}.text`, prm)}</span>
                  </li>
                ))}
              </ul>
            </Section>
            <Section id="limits" title={t('mpage.limits')}>
              <ul className="plain-list">{limits.map(([k, prm]) => (<li key={k}>{t(`mpage.lim.${k}`, prm)}</li>))}</ul>
            </Section>
            <Section id="certificate" title={t('mpage.cert')}>
              <p className="panel__lead">{t('mpage.certLead')}</p>
              <ol className="flow-steps">
                {['c1', 'c2', 'c3'].map((k) => (<li key={k}><strong>{t(`mpage.${k}`)}</strong><span>{t(`mpage.${k}d`)}</span></li>))}
              </ol>
              <Link className="more-link" to="/verify">{t('mpage.verifyLink')}<span aria-hidden="true"> →</span></Link>
            </Section>
            <Section id="agents" title={t('mpage.agents')}>
              <p className="panel__lead">{t('mpage.agentsLead')}</p>
              <details className="disclosure" id="mcp">
                <summary>{t('mpage.mcp')}</summary>
                <div>
                  <p>{t('mpage.mcpText')}</p>
                  <pre className="code">{'POST /mcp  ·  should_pay(account)\nGET /api/should-pay?account=0.0.x'}</pre>
                </div>
              </details>
              <details className="disclosure">
                <summary>{t('mpage.x402')}</summary>
                <div><p>{t('mpage.x402Text')}</p></div>
              </details>
            </Section>
          </>
        )}
      </div>
    </div>
  );
}
