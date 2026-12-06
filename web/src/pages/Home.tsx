// Landing: audit form, how the Thing judges, MCP and latest public stones.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toasts';
import { api } from '../lib/api';
import { connectHashPack, signX402Payment } from '../lib/hashpack';
import { bindrune } from '../../../brand/bindrune/bindrune.js';
import { mountVerdictScene, playVerdict } from '../../../brand/motion/bonk.js';

const ID_RE = /^0\.0\.\d{1,12}(?:-[a-z]{5})?$/i;
const ENS_RE = /^0-0-\d{1,12}(\.[a-z0-9-]+)+\.eth$/i;
const BAD_ACCOUNT = 'That is not a Hedera account. Use the format 0.0.12345.';
const STEP_TEXTS = ['Huginn and Muninn are reading…', 'Separating the wheat from Loki\'s chaff.', 'The Thing deliberates.', 'Chisel in hand.'];
const STEP_LABELS = ['Reading the history on Mirror Node.', 'Classifying transactions: third-party, linked and circular.', 'Computing the verdict.', 'Carving the stone on HCS.'];
const STEP_DELAYS = [2500, 4000, 3000];

// Number/date formatting
const nf1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 0 });
const fmtPct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${nf1.format(n)} %`);
const fmtDate = (iso?: string) => (iso ? new Date(iso).toISOString().slice(0, 10) : '—');
const VERDICT: Record<string, { label: string; chip: string }> = {
  verified: { label: 'Verified', chip: 'verified' },
  partial: { label: 'Partial', chip: 'partial' },
  suspect: { label: 'Suspicious', chip: 'suspect' },
  none: { label: 'No verdict', chip: '' },
};

interface Stone {
  hash: string;
  account: string;
  verdict: string;
  thirdPct: number;
  generatedAt: string;
  cert?: { status?: string; sequence?: number };
}

/** Hall stone card (landing). */
function HallCard({ s }: { s: Stone }) {
  const v = VERDICT[s.verdict] || VERDICT.none;
  return (
    <li className="hall-card" data-verdict={s.verdict}>
      {/* SVG generated locally from a validated ID */}
      <div className="rune" aria-hidden="true" dangerouslySetInnerHTML={{ __html: bindrune(s.account, { size: 64, theme: 'dark', caption: false }) }} />
      <div>
        <div><a className="aud-link" href={`/report/${s.hash}`}>{s.account}</a></div>
        <p>
          <span className={`aud-chip ${v.chip ? `aud-chip--${v.chip}` : ''}`}>{v.label}</span> {s.verdict === 'none' ? 'no income' : `${fmtPct(s.thirdPct)} third-party`}
        </p>
        <p>{`${fmtDate(s.generatedAt)} · ${s.cert?.status === 'published' ? `HCS #${s.cert.sequence}` : 'HCS pending'}`}</p>
      </div>
    </li>
  );
}

/** Landing: "Trial of the Thing". */
export function Home() {
  const [account, setAccount] = useState('');
  const [owners, setOwners] = useState('');
  const [consent, setConsent] = useState(false);
  const [listed, setListed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [paywall, setPaywall] = useState<{ text: string; cmd: string; pr: any; acc: string; list: string[] } | null>(null);
  const [wcId, setWcId] = useState<string | null>(null);
  const [network, setNetwork] = useState('testnet');
  const [payBusy, setPayBusy] = useState(false);
  const [payMsg, setPayMsg] = useState<string | null>(null);
  const [wallet, setWallet] = useState<string | null>(null);
  const [stones, setStones] = useState<Stone[] | null>(null);
  const hero = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLInputElement>(null);
  const ownersRef = useRef<HTMLInputElement>(null);
  const consentRef = useRef<HTMLInputElement>(null);
  const paywallRef = useRef<HTMLElement>(null);

  useEffect(() => {
    document.title = 'Audithor · Trial of the Thing for AI agents on Hedera';
  }, []);

  // Decorative hero scene
  useEffect(() => {
    const el = hero.current;
    if (!el || el.firstChild || getComputedStyle(el.parentElement!).display === 'none') return;
    const sc = mountVerdictScene(el, 'verified');
    const id = setTimeout(() => playVerdict(sc, 'verified', { announce: false }), 400);
    return () => clearTimeout(id);
  }, []);

  // Latest stones
  useEffect(() => {
    api<{ stones: Stone[] }>('/api/hall').then((r) => setStones(r.ok ? r.data?.stones || [] : []));
  }, []);

  useEffect(() => {
    fetch('/api/config').then((r) => r.json()).then((c) => { setWcId(c?.wallet?.walletConnectProjectId || null); setNetwork(c?.network || 'testnet'); }).catch(() => {});
  }, []);

  // Step progress while judging
  useEffect(() => {
    if (!busy) return;
    setStep(0);
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (i < STEP_DELAYS.length) timer = setTimeout(() => (i++, setStep(i), tick()), STEP_DELAYS[i]);
    };
    tick();
    return () => clearTimeout(timer);
  }, [busy]);

  function onAccountInput(v: string) {
    setAccount(v);
    const x = v.trim();
    if (!x || ID_RE.test(x) || ENS_RE.test(x) || /^[\d.]*$/.test(x) || /^[0-9a-z.-]*$/i.test(x)) setError(null);
    else setError(BAD_ACCOUNT);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const acc = account.trim().toLowerCase();
    if (!ID_RE.test(acc) && !ENS_RE.test(acc)) {
      setError(BAD_ACCOUNT);
      accountRef.current?.focus();
      return;
    }
    if (!consent) {
      toast('warning', 'Confirmation needed', 'Confirm the account is yours or that you have permission to audit it.');
      consentRef.current?.focus();
      return;
    }
    const list = owners.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
    if (list.some((o) => !ID_RE.test(o))) {
      toast('error', 'Invalid owner account', 'Use the format 0.0.12345, comma-separated.');
      ownersRef.current?.focus();
      return;
    }
    setPaywall(null);
    setBusy(true);
    const res = await api('/api/audits', { method: 'POST', body: JSON.stringify({ account: acc, owners: list, consent: true, listed }) });
    setBusy(false);
    if (res.status === 201) {
      sessionStorage.setItem('aud-play', res.data.hash);
      if (res.data.certificate?.status === 'published') sessionStorage.setItem('aud-toast-hcs', `${res.data.certificate.topicId}|${res.data.certificate.sequence}`);
      location.assign(`/report/${res.data.hash}`);
      return;
    }
    if (res.status === 402) {
      const a = res.data?.accepts?.[0];
      setPaywall({
        text: `${res.data?.message || 'Payment required.'} Pay to: ${a?.payTo} · network ${a?.network}.`,
        cmd: `PAYER_ACCOUNT_ID=0.0.x PAYER_PRIVATE_KEY=… \\\n  node scripts/pay-and-audit.mjs ${acc} --api ${location.origin}`,
        pr: res.data,
        acc,
        list,
      });
      setPayMsg(null);
      setTimeout(() => paywallRef.current?.focus(), 0);
      return;
    }
    const msg = res.data?.error?.message || (res.status === 0 ? 'Mirror Node did not answer. Nothing was charged. Try again in a few seconds.' : 'The hammer slipped. Something failed on our side. Nothing was charged.');
    if (res.data?.error?.code === 'not_found' || res.data?.error?.code === 'bad_account') setError(msg);
    toast('error', res.status === 404 ? 'Account not found' : res.status === 429 ? 'Too many requests' : 'The trial could not be completed', msg);
  }

  async function payWithHashPack() {
    if (!paywall || !wcId) return;
    const req = paywall.pr?.accepts?.[0];
    setPayBusy(true);
    setPayMsg(null);
    try {
      const accountId = wallet || (await connectHashPack(wcId, network));
      setWallet(accountId);
      setPayMsg('Approve the payment in HashPack…');
      const { header } = await signX402Payment(wcId, paywall.pr, req, network);
      setPayMsg('Payment signed. Settling on Hedera and judging…');
      setBusy(true);
      const res = await api('/api/audits', { method: 'POST', headers: { 'content-type': 'application/json', 'PAYMENT-SIGNATURE': header }, body: JSON.stringify({ account: paywall.acc, owners: paywall.list, consent: true, listed }) });
      setBusy(false);
      if (res.status === 201) {
        sessionStorage.setItem('aud-play', res.data.hash);
        location.assign(`/report/${res.data.hash}`);
        return;
      }
      setPayMsg(res.data?.message || res.data?.error?.message || 'The payment was not accepted. Nothing was charged.');
    } catch (e: any) {
      setPayMsg(e?.message || 'The wallet request was cancelled.');
    } finally {
      setPayBusy(false);
      setBusy(false);
    }
  }

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="wrap">
          <div>
            <p className="aud-eyebrow">Trial of the Thing · Hedera testnet</p>
            <h1 className="hero__title" id="hero-title">Facts are carved <em>in stone.</em></h1>
            <p className="hero__lead">Audithor audits AI agents on Hedera: it separates third-party income from circular flows and carves the verdict on a verifiable rune stone.</p>

            <form className="aud-field audit-form" id="audit-form" noValidate onSubmit={onSubmit}>
              <label className="aud-label" htmlFor="account">Agent's Hedera account</label>
              <div className="aud-input-group">
                <div className="aud-input-wrap">
                  <Icon name="cuervo" />
                  <input className="aud-input" id="account" name="account" inputMode="decimal" autoComplete="off" spellCheck={false} placeholder="0.0.4519027" aria-describedby="account-hint account-error" required maxLength={40} aria-invalid={error ? 'true' : 'false'} ref={accountRef} value={account} onChange={(e) => onAccountInput(e.target.value)} />
                </div>
                <button className="aud-btn aud-btn--primary" type="submit" id="audit-btn" disabled={busy} aria-busy={busy || undefined}>
                  {busy ? <span className="aud-btn__spinner" aria-hidden="true" /> : null}
                  <Icon name="martillo" />
                  <span>{busy ? 'Judging…' : 'Audit'}</span>
                </button>
              </div>
              <p className="aud-hint" id="account-hint">Paste an account. Let the stones speak.</p>
              <p className="aud-error" id="account-error" hidden={!error}>
                <Icon name="runa-isa" />
                <span id="account-error-text">{error}</span>
              </p>

              <div className="checks">
                <label className="check"><input type="checkbox" id="consent" required aria-describedby="consent-note" ref={consentRef} checked={consent} onChange={(e) => setConsent(e.target.checked)} /> <span>The account is mine, or I have its owner's permission to audit it.</span></label>
                <label className="check"><input type="checkbox" id="listed" checked={listed} onChange={(e) => setListed(e.target.checked)} /> <span>Show the stone in the Hall of Stones (optional public ranking).</span></label>
              </div>
              <p className="form-note" id="consent-note">The audit uses only public on-chain information (Mirror Node). Findings are presented as evidence, not as accusation.</p>
              <details className="adv">
                <summary>Declare owner accounts (optional)</summary>
                <label className="aud-label" htmlFor="owners">Accounts the owner controls, comma-separated</label>
                <div className="aud-input-wrap"><input className="aud-input" id="owners" name="owners" inputMode="decimal" autoComplete="off" spellCheck={false} placeholder="0.0.1234, 0.0.5678" maxLength={220} ref={ownersRef} value={owners} onChange={(e) => setOwners(e.target.value)} /></div>
                <p className="aud-hint">Their direct transfers to the agent count as capital contributions, not income; clients they fund are flagged as linked.</p>
              </details>
            </form>

            <div className="progress" id="progress" hidden={!busy}>
              <div className="aud-ravens" role="status" aria-live="polite">
                <div className="aud-ravens__stage" aria-hidden="true">
                  <svg className="aud-ravens__bird aud-ravens__bird--huginn"><use href="#aud-i-cuervo" /></svg>
                  <svg className="aud-ravens__bird aud-ravens__bird--muninn"><use href="#aud-i-cuervo" /></svg>
                  <div className="aud-ravens__ledger"><i></i><i></i><i></i></div>
                </div>
                <p className="aud-ravens__text" id="progress-text">{STEP_TEXTS[step]}</p>
              </div>
              <ol id="steps">
                {STEP_LABELS.map((l, k) => (
                  <li key={k} className={k < step ? 'is-done' : k === step ? 'is-active' : ''}>{l}</li>
                ))}
              </ol>
            </div>

            <section className="card paywall" id="paywall" hidden={!paywall} aria-labelledby="paywall-title" tabIndex={-1} ref={paywallRef}>
              <h2 id="paywall-title">Payment required by x402</h2>
              <p id="paywall-text">{paywall?.text}</p>
              {wcId ? (
                <div style={{ margin: '12px 0' }}>
                  <button className="aud-btn aud-btn--primary" type="button" onClick={payWithHashPack} disabled={payBusy} aria-busy={payBusy || undefined}>
                    {payBusy ? <span className="aud-btn__spinner" aria-hidden="true" /> : null}
                    <span>{wallet ? `Pay ${paywall?.pr?.accepts?.[0] ? '' : ''}with HashPack (${wallet})` : 'Pay with HashPack'}</span>
                  </button>
                  {payMsg ? <p className="aud-hint" role="status" style={{ marginTop: 8 }}>{payMsg}</p> : null}
                </div>
              ) : (
                <p className="aud-hint">Wallet payment is disabled: set <code>WALLETCONNECT_PROJECT_ID</code> on the server to enable "Pay with HashPack".</p>
              )}
              <p className="aud-muted" style={{ fontSize: 'var(--aud-text-sm)' }}>
                Each account's first audit is free. Later ones are charged via x402 and settled on Hedera through the facilitator. Pay from an x402 agent or client (<code>PAYMENT-SIGNATURE</code> header) or with the repository script:
              </p>
              <pre className="code" id="paywall-cmd">{paywall?.cmd}</pre>
            </section>
          </div>
          <div className="hero__art" aria-hidden="true"><div id="hero-scene" ref={hero} /></div>
        </div>
      </section>

      <section className="section" aria-labelledby="how-title">
        <div className="wrap">
          <div className="section__head">
            <p className="aud-eyebrow">How the Thing judges</p>
            <h2 className="aud-h2" id="how-title">From history to stone</h2>
            <p className="aud-muted">Central question: what share of an agent's income comes from counterparties independent of its owner? Everything from public chain data.</p>
          </div>
          <ol className="steps">
            <li className="card"><Icon name="cuervo" /><h3>Read</h3><p>Payments received and sent in the last 90 days: amounts, dates and counterparties, from Mirror Node.</p></li>
            <li className="card"><Icon name="hilo" /><h3>Trace</h3><p>Funding origin of each client several hops back, circular flows, shared keys and accounts with no history of their own.</p></li>
            <li className="card"><Icon name="balanza" /><h3>Rule</h3><p>Verified, Partial or Suspicious with open rules and published thresholds. Every finding links to HashScan.</p></li>
            <li className="card"><Icon name="sello" /><h3>Engrave</h3><p>The report's SHA-256 hash is written to Hedera Consensus Service. Anyone can verify it without trusting Audithor.</p></li>
          </ol>
        </div>
      </section>

      <section className="section" aria-labelledby="mcp-title">
        <div className="wrap split-2">
          <div className="section__head">
            <p className="aud-eyebrow">MCP · check before you pay</p>
            <h2 className="aud-h2" id="mcp-title">Look before you cross the bridge</h2>
            <p className="aud-muted">Buyer agents can check the verdict of any audited account before paying. The response includes verdict, third-party percentage, window and a link to the stone on HCS.</p>
            <p><Link className="aud-link" to="/methodology#mcp">How to connect the MCP tool <code>should_pay</code></Link></p>
          </div>
          <pre className="code" aria-label="Example query">{`GET /api/should-pay?account=0.0.4519027

{
  "recommend": true,
  "score": 87,
  "verdict": "verified",
  "third_party_pct": 87.5,
  "window_days": 90,
  "evidence_url": "…/report/3f9a…",
  "hcs_topic": "0.0.5521",
  "hcs_sequence": 118
}`}</pre>
        </div>
      </section>

      <section className="section" aria-labelledby="recent-title">
        <div className="wrap">
          <div className="section__head">
            <p className="aud-eyebrow">Hall of Stones</p>
            <h2 className="aud-h2" id="recent-title">Latest public stones</h2>
          </div>
          <div id="recent">
            {stones === null ? null : !stones.length ? (
              <div className="aud-empty">
                <div className="aud-empty__art" aria-hidden="true"><Icon name="piedra" /></div>
                <h3 className="aud-empty__title">The Hall of Stones is empty</h3>
                <p className="aud-empty__text">No stones engraved yet. The first one could be yours.</p>
                <a className="aud-btn aud-btn--primary aud-btn--sm" href="/#audit-form">Audit an agent</a>
              </div>
            ) : (
              <>
                <ul className="hall">{stones.slice(0, 6).map((s) => (<HallCard key={s.hash} s={s} />))}</ul>
                <p style={{ marginTop: '1rem' }}><Link className="aud-link" to="/hall">See the full Hall of Stones</Link></p>
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
