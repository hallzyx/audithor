// Independent verifier: reads HCS from Mirror Node (not from Audithor) and recomputes the hash in the browser.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toasts';
import { ExtLink } from '../components/Ui';
import { reportHash } from '../lib/canonical';
import { fmtPct, t, useLang } from '../lib/i18n';
import { useTitle } from '../lib/useTitle';

const MIRRORS: Record<string, string> = { testnet: 'https://testnet.mirrornode.hedera.com', mainnet: 'https://mainnet.mirrornode.hedera.com' };
const ID = /^0\.0\.\d{1,12}$/;

/** Localizable text: key + parameters (translated at render time, so it changes with the language). */
type Msg = string | [string, Record<string, any>?];
const tx = (m?: Msg): string => (m === undefined ? '' : typeof m === 'string' ? m : t(m[0], m[1]));

interface Check {
  ok: boolean | 'pending';
  title: Msg;
  detail?: Msg;
}
interface Outcome {
  state: 'ok' | 'fail' | 'busy' | 'partial';
  title: Msg;
  sub?: Msg;
  checks: Check[];
  raw?: string;
  links?: { hash?: string; topic?: string };
}

const ICON = { ok: 'sello', fail: 'runa-isa', busy: 'cuervo', partial: 'grieta' } as const;

/** "Verify a certificate" page. */
export function Verify() {
  useLang();
  useTitle('titles.verify');
  const params = new URLSearchParams(location.search);
  const [topic, setTopic] = useState(params.get('topic') || '');
  const [seq, setSeq] = useState(params.get('seq') || '');
  const [err, setErr] = useState(false);
  const [bad, setBad] = useState({ topic: false, seq: false });
  const [out, setOut] = useState<Outcome | null>(null);
  const [network, setNetwork] = useState('testnet');
  const uploaded = useRef<any>(null);
  const head = useRef<HTMLHeadingElement>(null);

  async function mirrorGet(net: string, path: string) {
    const res = await fetch(MIRRORS[net] + path, { headers: { accept: 'application/json' } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function verify(tp: string, sq: string, net = network) {
    const checks: Check[] = [];
    const push = (ok: Check['ok'], title: Msg, detail?: Msg) => checks.push({ ok, title, detail });
    const show = (o: Omit<Outcome, 'checks'>) => setOut({ ...o, checks: [...checks] });
    show({ state: 'busy', title: ['verify.busy'], sub: ['verify.busySub'] });
    let allOk = true;
    const fail = (a: Msg, d?: Msg) => ((allOk = false), push(false, a, d));
    let raw = '';
    const done = (ok: boolean | null, msg?: any) => {
      const base = ok === true ? { state: 'ok' as const, title: ['verify.ok'] as Msg, sub: ['verify.okSub', { account: msg?.account }] as Msg } : ok === false ? { state: 'fail' as const, title: ['verify.fail'] as Msg, sub: ['verify.failSub'] as Msg } : { state: 'partial' as const, title: ['verify.incomplete'] as Msg, sub: ['verify.incompleteSub'] as Msg };
      show({ ...base, raw, links: msg ? { hash: msg.reportHash, topic: tp } : undefined });
      setTimeout(() => head.current?.focus(), 0);
    };
    try {
      const m = await mirrorGet(net, `/api/v1/topics/${tp}/messages/${sq}`);
      if (!m) return fail(['verify.c.notFound'], ['verify.c.notFoundD', { seq: sq, topic: tp }]), done(false);
      const text = new TextDecoder().decode(Uint8Array.from(atob(m.message), (c) => c.charCodeAt(0)));
      raw = text;
      push(true, ['verify.c.read'], ['verify.c.readD', { ts: m.consensus_timestamp, payer: m.payer_account_id }]);
      let msg: any;
      try {
        msg = JSON.parse(text);
      } catch {
        return fail(['verify.c.notJson']), done(false);
      }
      if (msg.schema !== 'audithor.cert/v1' || !/^[0-9a-f]{64}$/.test(msg.reportHash || '')) return fail(['verify.c.schema'], String(msg.schema)), done(false);
      push(true, ['verify.c.schemaOk'], ['verify.c.schemaOkD', { account: msg.account, verdict: t(`verdict.${msg.verdict}.label`), pct: fmtPct(msg.thirdPct) }]);
      const info = await mirrorGet(net, `/api/v1/topics/${tp}`);
      if (info?.submit_key?.key) push(true, ['verify.c.key'], ['verify.c.keyD', { key: `${info.submit_key.key.slice(0, 16)}…` }]);
      else push('pending', ['verify.c.noKey'], ['verify.c.noKeyD']);
      let report = uploaded.current;
      let source: string = t('verify.c.uploaded');
      if (!report) {
        source = msg.reportUrl;
        try {
          const u = new URL(msg.reportUrl);
          if (u.origin !== location.origin) throw new Error('origin');
          report = await (await fetch(u.pathname)).json();
        } catch {
          push('pending', ['verify.c.noReport'], ['verify.c.noReportD']);
          return done(null, msg);
        }
      }
      const h = await reportHash(report);
      if (h === msg.reportHash) push(true, ['verify.c.hashOk'], `${h} · ${source}`);
      else fail(['verify.c.hashBad'], ['verify.c.hashBadD', { a: h, b: msg.reportHash }]);
      const same = report.subject?.account === msg.account && report.verdict?.code === msg.verdict && report.metrics?.pct?.third === msg.thirdPct;
      if (same) push(true, ['verify.c.same']);
      else fail(['verify.c.diff']);
      done(allOk, msg);
    } catch (e: any) {
      fail(['verify.c.mirror'], String(e.message || e));
      done(false);
    }
  }

  // Stone not engraved on HCS: only the report integrity is checked.
  async function verifyLocal(hash: string) {
    const checks: Check[] = [];
    setOut({ state: 'busy', title: ['verify.busy'], sub: ['verify.busySub'], checks });
    let report = uploaded.current;
    if (!report) {
      const res = await fetch(`/api/reports/${hash}`).catch(() => null);
      report = res && res.ok ? await res.json().catch(() => null) : null;
    }
    if (!report) {
      checks.push({ ok: false, title: ['verify.c.reportMissing'] });
      return setOut({ state: 'fail', title: ['verify.fail'], sub: ['verify.failSub'], checks });
    }
    const h = await reportHash(report);
    checks.push({ ok: h === hash, title: h === hash ? ['verify.c.idOk'] : ['verify.c.idBad'], detail: h });
    checks.push({ ok: 'pending', title: ['verify.c.notRecorded'], detail: ['verify.c.notRecordedD'] });
    setOut(h === hash ? { state: 'partial', title: ['verify.integrity'], sub: ['verify.integritySub'], checks, links: { hash } } : { state: 'fail', title: ['verify.fail'], sub: ['verify.failSub'], checks, links: { hash } });
    setTimeout(() => head.current?.focus(), 0);
  }

  // Last verification, to repeat it when the language changes (texts are already translated at render time).
  useEffect(() => {
    let live = true;
    (async () => {
      let net = 'testnet';
      try {
        const cfg = await (await fetch('/api/config')).json();
        if (MIRRORS[cfg.network]) net = cfg.network;
        if (live) {
          setNetwork(net);
          if (cfg.hcs?.topicId && !params.get('topic')) setTopic(cfg.hcs.topicId);
        }
      } catch {
        /* the verifier works the same with testnet */
      }
      const tp = params.get('topic');
      const s = params.get('seq');
      const h = params.get('hash');
      if (tp && s && ID.test(tp) && /^\d+$/.test(s)) verify(tp, s, net);
      else if (h && /^[0-9a-f]{64}$/.test(h)) verifyLocal(h);
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const tp = topic.trim();
    const sq = seq.trim();
    const badTopic = !ID.test(tp);
    const badSeq = !/^\d{1,12}$/.test(sq) || sq === '0';
    if (badTopic || badSeq) {
      setErr(true);
      setBad({ topic: badTopic, seq: badSeq });
      return;
    }
    setErr(false);
    setBad({ topic: false, seq: false });
    history.replaceState(null, '', `?topic=${tp}&seq=${sq}`);
    verify(tp, sq);
  }

  async function onFile(f?: File) {
    if (!f) return;
    if (f.size > 5_000_000) return toast('error', t('verify.fileTooBig'), t('verify.fileTooBigD'));
    try {
      uploaded.current = JSON.parse(await f.text());
      toast('info', t('verify.fileLoaded'), f.name);
    } catch {
      toast('error', t('verify.fileBad'), t('verify.fileBadD'));
    }
  }

  return (
    <div className="page" style={{ ['--page' as any]: '760px' }}>
      <p className="eyebrow">
        <span>{t('verify.eyebrow')}</span>
        <span className="eyebrow__flavor">{t('verify.flavor')}</span>
      </p>
      <h1 className="page-title">{t('verify.title')}</h1>
      <p className="page-sub">{t('verify.sub')}</p>

      <form className="vform" noValidate onSubmit={onSubmit}>
        <div className="aud-field">
          <label className="aud-label" htmlFor="topic">{t('verify.topic')}</label>
          <div className="aud-input-wrap">
            <input className="aud-input" id="topic" inputMode="decimal" placeholder="0.0.5521" autoComplete="off" spellCheck={false} maxLength={30} aria-describedby="vform-err" aria-invalid={bad.topic} value={topic} onChange={(e) => setTopic(e.target.value)} />
          </div>
        </div>
        <div className="aud-field">
          <label className="aud-label" htmlFor="seq">{t('verify.seq')}</label>
          <div className="aud-input-wrap">
            <input className="aud-input" id="seq" inputMode="numeric" placeholder="118" autoComplete="off" maxLength={12} aria-describedby="vform-err" aria-invalid={bad.seq} value={seq} onChange={(e) => setSeq(e.target.value)} />
          </div>
        </div>
        <button className="aud-btn aud-btn--primary" type="submit">
          <Icon name="runa-dagaz" />
          <span>{t('verify.go')}</span>
        </button>
        <p className="form-error" id="vform-err" role="alert" hidden={!err}>{t('verify.invalid')}</p>
        <details className="disclosure">
          <summary>{t('verify.ownFile')}</summary>
          <p>{t('verify.ownFileHelp')}</p>
          <label className="drop" htmlFor="file">
            <span>{t('verify.upload')}</span> <input type="file" id="file" accept="application/json,.json" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
        </details>
      </form>

      <section className="result" hidden={!out} aria-labelledby="res-head" data-state={out?.state}>
        <div className="result__banner">
          <svg className="aud-icon" aria-hidden="true"><use href={`#aud-i-${out ? ICON[out.state] : 'sello'}`} /></svg>
          <div>
            <h2 id="res-head" tabIndex={-1} ref={head}>{tx(out?.title)}</h2>
            <p id="res-sub">{tx(out?.sub)}</p>
          </div>
        </div>
        <ul className="checks-v" aria-live="polite">
          {out?.checks.map((c, i) => {
            const state = c.ok === true ? 'pass' : c.ok === false ? 'fail' : 'pending';
            return (
              <li key={i} data-ok={String(c.ok)}>
                <span className="mark" aria-hidden="true">{c.ok === true ? '✓' : c.ok === false ? '✕' : '!'}</span>
                <div>
                  <strong>
                    {tx(c.title)}
                    <span className="aud-visually-hidden"> ({t(`verify.state.${state}`)})</span>
                  </strong>
                  {c.detail ? <div className="detail">{tx(c.detail)}</div> : null}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="state__actions" style={{ justifyContent: 'flex-start' }}>
          {out?.links?.hash ? <a className="aud-btn aud-btn--sm" href={`/report/${out.links.hash}`}>{t('verify.openReport')}</a> : null}
          {out?.links?.topic ? <ExtLink href={`https://hashscan.io/${network}/topic/${out.links.topic}`} className="aud-btn aud-btn--sm aud-btn--ghost">{t('verify.hashscan')}</ExtLink> : null}
        </p>
        <details className="disclosure" hidden={!out?.raw}>
          <summary>{t('verify.raw')}</summary>
          <pre className="code" style={{ margin: '0 var(--aud-space-4) var(--aud-space-4)' }}>{out?.raw}</pre>
        </details>
      </section>

      <section className="howto" aria-labelledby="how-title">
        <h2 className="panel__title" id="how-title">{t('verify.how.title')}</h2>
        <ol className="steps-v">
          {['s1', 's2', 's3'].map((k) => (
            <li key={k}>
              <strong>{t(`verify.how.${k}`)}</strong>
              <span>{t(`verify.how.${k}d`)}</span>
            </li>
          ))}
        </ol>
        <details className="disclosure disclosure--flat">
          <summary>{t('verify.cli')}</summary>
          <pre className="code">npm run verify -- --topic 0.0.x --seq N</pre>
        </details>
      </section>
    </div>
  );
}
