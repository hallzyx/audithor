// Verificador independiente: lee HCS desde Mirror Node (no desde Audithor) y recalcula el hash en el navegador.
import { $, el, t, initShell, onLang, toast } from './ui.js';
import { fmtPct } from './i18n.js';
import { extLink } from './common.js';
import { reportHash } from './canonical.js';

const MIRRORS = { testnet: 'https://testnet.mirrornode.hedera.com', mainnet: 'https://mainnet.mirrornode.hedera.com' };
const ID = /^0\.0\.\d{1,12}$/;
let network = 'testnet';
let uploaded = null;
let last = null; // última verificación, para repetirla al cambiar de idioma
const params = new URLSearchParams(location.search);
const checks = $('#checks');

function check(ok, title, detail) {
  const state = ok === true ? 'pass' : ok === false ? 'fail' : 'pending';
  checks.append(el('li', { 'data-ok': String(ok) }, el('span', { class: 'mark', 'aria-hidden': 'true' }, ok === true ? '✓' : ok === false ? '✕' : '!'), el('div', {}, el('strong', {}, title, el('span', { class: 'aud-visually-hidden' }, ` (${t(`verify.state.${state}`)})`)), detail ? el('div', { class: 'detail' }, detail) : null)));
}
function banner(state, title, sub) {
  const r = $('#result');
  r.hidden = false;
  r.dataset.state = state;
  $('#res-head').textContent = title;
  $('#res-sub').textContent = sub || '';
  $('#res-icon').setAttribute('href', `#aud-i-${state === 'ok' ? 'sello' : state === 'fail' ? 'runa-isa' : state === 'busy' ? 'cuervo' : 'grieta'}`);
}
function reset() {
  checks.replaceChildren();
  $('#raw').textContent = '';
  $('#raw-box').hidden = true;
  $('#res-links').replaceChildren();
}

async function mirrorGet(path) {
  const res = await fetch(MIRRORS[network] + path, { headers: { accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function verify(topic, seq) {
  last = () => verify(topic, seq);
  reset();
  banner('busy', t('verify.busy'), t('verify.busySub'));
  let allOk = true;
  const fail = (a, d) => ((allOk = false), check(false, a, d));
  try {
    const path = `/api/v1/topics/${topic}/messages/${seq}`;
    const m = await mirrorGet(path);
    if (!m) return fail(t('verify.c.notFound'), t('verify.c.notFoundD', { seq, topic })), done(false);
    const text = new TextDecoder().decode(Uint8Array.from(atob(m.message), (c) => c.charCodeAt(0)));
    $('#raw').textContent = text;
    $('#raw-box').hidden = false;
    check(true, t('verify.c.read'), t('verify.c.readD', { ts: m.consensus_timestamp, payer: m.payer_account_id }));
    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      return fail(t('verify.c.notJson')), done(false);
    }
    if (msg.schema !== 'audithor.cert/v1' || !/^[0-9a-f]{64}$/.test(msg.reportHash || '')) return fail(t('verify.c.schema'), String(msg.schema)), done(false);
    check(true, t('verify.c.schemaOk'), t('verify.c.schemaOkD', { account: msg.account, verdict: t(`verdict.${msg.verdict}.label`), pct: fmtPct(msg.thirdPct) }));
    const info = await mirrorGet(`/api/v1/topics/${topic}`);
    if (info?.submit_key?.key) check(true, t('verify.c.key'), t('verify.c.keyD', { key: `${info.submit_key.key.slice(0, 16)}…` }));
    else check('pending', t('verify.c.noKey'), t('verify.c.noKeyD'));
    let report = uploaded;
    let source = t('verify.c.uploaded');
    if (!report) {
      source = msg.reportUrl;
      try {
        const u = new URL(msg.reportUrl);
        if (u.origin !== location.origin) throw new Error('origin');
        report = await (await fetch(u.pathname)).json();
      } catch {
        check('pending', t('verify.c.noReport'), t('verify.c.noReportD'));
        return done(null);
      }
    }
    const h = await reportHash(report);
    if (h === msg.reportHash) check(true, t('verify.c.hashOk'), `${h} · ${source}`);
    else fail(t('verify.c.hashBad'), t('verify.c.hashBadD', { a: h, b: msg.reportHash }));
    const same = report.subject?.account === msg.account && report.verdict?.code === msg.verdict && report.metrics?.pct?.third === msg.thirdPct;
    if (same) check(true, t('verify.c.same'));
    else fail(t('verify.c.diff'));
    done(allOk, msg, topic);
  } catch (e) {
    fail(t('verify.c.mirror'), String(e.message || e));
    done(false);
  }
}

function done(ok, msg, topic) {
  if (ok === true) banner('ok', t('verify.ok'), t('verify.okSub', { account: msg.account }));
  else if (ok === false) banner('fail', t('verify.fail'), t('verify.failSub'));
  else banner('partial', t('verify.incomplete'), t('verify.incompleteSub'));
  if (msg) $('#res-links').replaceChildren(el('a', { class: 'aud-btn aud-btn--sm', href: `/report/${msg.reportHash}` }, t('verify.openReport')), extLink(`https://hashscan.io/${network}/topic/${topic}`, t('verify.hashscan'), 'aud-btn aud-btn--sm aud-btn--ghost'));
  $('#res-head').focus({ preventScroll: false });
}

async function verifyLocal(hash) {
  // Piedra sin grabar en HCS: solo se comprueba la integridad del informe.
  last = () => verifyLocal(hash);
  reset();
  banner('busy', t('verify.busy'), t('verify.busySub'));
  let report = uploaded;
  if (!report) {
    const res = await fetch(`/api/reports/${hash}`).catch(() => null);
    report = res && res.ok ? await res.json().catch(() => null) : null;
  }
  if (!report) {
    check(false, t('verify.c.reportMissing'));
    return banner('fail', t('verify.fail'), t('verify.failSub'));
  }
  const h = await reportHash(report);
  check(h === hash, h === hash ? t('verify.c.idOk') : t('verify.c.idBad'), h);
  check('pending', t('verify.c.notRecorded'), t('verify.c.notRecordedD'));
  if (h === hash) banner('partial', t('verify.integrity'), t('verify.integritySub'));
  else banner('fail', t('verify.fail'), t('verify.failSub'));
  $('#res-links').replaceChildren(el('a', { class: 'aud-btn aud-btn--sm', href: `/report/${hash}` }, t('verify.openReport')));
  $('#res-head').focus();
}

$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (f.size > 5_000_000) return toast('error', t('verify.fileTooBig'), t('verify.fileTooBigD'));
  try {
    uploaded = JSON.parse(await f.text());
    toast('info', t('verify.fileLoaded'), f.name);
  } catch {
    toast('error', t('verify.fileBad'), t('verify.fileBadD'));
  }
});
$('#vform').addEventListener('submit', (e) => {
  e.preventDefault();
  const topic = $('#topic').value.trim();
  const seq = $('#seq').value.trim();
  const err = $('#vform-err');
  if (!ID.test(topic) || !/^\d{1,12}$/.test(seq) || seq === '0') {
    err.textContent = t('verify.invalid');
    err.hidden = false;
    for (const i of [$('#topic'), $('#seq')]) i.setAttribute('aria-invalid', String(i.id === 'topic' ? !ID.test(topic) : !/^\d{1,12}$/.test(seq) || seq === '0'));
    return;
  }
  err.hidden = true;
  history.replaceState(null, '', `?topic=${topic}&seq=${seq}`);
  verify(topic, seq);
});

(async () => {
  await initShell();
  onLang(() => last && last());
  try {
    const cfg = await (await fetch('/api/config')).json();
    if (MIRRORS[cfg.network]) network = cfg.network;
    if (cfg.hcs?.topicId && !params.get('topic')) $('#topic').value = cfg.hcs.topicId;
  } catch {
    /* el verificador funciona igual con testnet */
  }
  const tp = params.get('topic');
  const s = params.get('seq');
  const h = params.get('hash');
  if (tp && s && ID.test(tp) && /^\d+$/.test(s)) {
    $('#topic').value = tp;
    $('#seq').value = s;
    verify(tp, s);
  } else if (h && /^[0-9a-f]{64}$/.test(h)) verifyLocal(h);
})();
