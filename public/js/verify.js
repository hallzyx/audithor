// Verificador independiente: lee HCS desde Mirror Node (no desde Audithor) y recalcula el hash.
import { $, el, boot, extLink, toast } from './common.js';
import { reportHash } from './canonical.js';

const MIRRORS = { testnet: 'https://testnet.mirrornode.hedera.com', mainnet: 'https://mainnet.mirrornode.hedera.com' };
const ID = /^0\.0\.\d{1,12}$/;
let network = 'testnet';
let uploaded = null;
const params = new URLSearchParams(location.search);

const checks = $('#checks');
function check(ok, title, detail) {
  checks.append(el('li', { 'data-ok': String(ok) }, el('span', { class: 'mark', 'aria-hidden': 'true' }, ok === true ? '✓' : ok === false ? '✗' : '…'), el('div', {}, el('strong', {}, title), detail ? el('div', { class: 'aud-muted' }, detail) : null, ok === true ? el('span', { class: 'aud-visually-hidden' }, ' (correcto)') : ok === false ? el('span', { class: 'aud-visually-hidden' }, ' (falló)') : null)));
}

async function mirrorGet(path) {
  const res = await fetch(MIRRORS[network] + path, { headers: { accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Mirror Node respondió ${res.status}`);
  return res.json();
}

async function verify(topic, seq) {
  $('#result').hidden = false;
  checks.replaceChildren();
  $('#raw').textContent = '';
  $('#res-head').textContent = 'Verificando…';
  let allOk = true;
  const fail = (t, d) => ((allOk = false), check(false, t, d));
  try {
    const path = `/api/v1/topics/${topic}/messages/${seq}`;
    const m = await mirrorGet(path);
    if (!m) return fail('Mensaje no encontrado', `Mirror Node no tiene el mensaje #${seq} del tema ${topic}.`), done(false);
    const text = new TextDecoder().decode(Uint8Array.from(atob(m.message), (c) => c.charCodeAt(0)));
    $('#raw').textContent = text;
    check(true, 'Mensaje leído de Mirror Node', `${MIRRORS[network]}${path} · consenso ${m.consensus_timestamp} · pagado por ${m.payer_account_id}`);
    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      return fail('El mensaje no es JSON'), done(false);
    }
    if (msg.schema !== 'audithor.cert/v1' || !/^[0-9a-f]{64}$/.test(msg.reportHash || '')) return fail('Esquema desconocido', String(msg.schema)), done(false);
    check(true, 'Piedra con esquema audithor.cert/v1', `Cuenta ${msg.account} · dictamen ${msg.verdict} · terceros ${msg.thirdPct} % · emitida ${msg.issuedAt}`);
    const info = await mirrorGet(`/api/v1/topics/${topic}`);
    if (info?.submit_key?.key) check(true, 'El tema tiene llave de envío', `Solo el titular de la llave ${info.submit_key.key.slice(0, 16)}… puede grabar en este tema.`);
    else check('pending', 'El tema no tiene llave de envío', 'Cualquiera puede escribir en él: confirma que el tema es el publicado por Audithor.');

    let report = uploaded;
    let source = 'archivo subido';
    if (!report) {
      source = msg.reportUrl;
      try {
        const u = new URL(msg.reportUrl);
        if (u.origin !== location.origin) throw new Error('origen distinto');
        report = await (await fetch(u.pathname)).json();
      } catch {
        check('pending', 'Informe no descargado', 'La URL del informe no es de este sitio. Sube el JSON del informe para compararlo.');
        return done(null);
      }
    }
    const h = await reportHash(report);
    if (h === msg.reportHash) check(true, 'El SHA-256 del informe coincide', `${h} (fuente: ${source})`);
    else fail('El SHA-256 del informe NO coincide', `Recalculado ${h} · grabado ${msg.reportHash}`);
    const same = report.subject?.account === msg.account && report.verdict?.code === msg.verdict && report.metrics?.pct?.third === msg.thirdPct;
    if (same) check(true, 'Cuenta, dictamen y porcentaje coinciden con el informe');
    else fail('Los datos del informe no coinciden con la piedra');
    done(allOk, msg);
  } catch (e) {
    fail('Mirror Node no respondió', String(e.message || e));
    done(false);
  }
}
function done(ok, msg) {
  $('#res-head').textContent = ok === true ? 'Piedra verificada' : ok === false ? 'La verificación falló' : 'Verificación incompleta';
  if (ok === true) toast('success', 'Piedra verificada', `El informe de ${msg.account} coincide con lo grabado en HCS.`);
  if (msg) checks.append(el('li', { 'data-ok': 'pending' }, el('span', { class: 'mark', 'aria-hidden': 'true' }, '→'), el('div', {}, extLink(`https://hashscan.io/${network}/topic/${$('#topic').value.trim()}`, 'Ver el tema en HashScan'), ' · ', el('a', { class: 'aud-link', href: `/informe/${msg.reportHash}` }, 'Abrir el informe'))));
}

async function verifyLocal(hash) {
  // Piedra sin grabar: solo se puede comprobar la integridad del informe.
  $('#result').hidden = false;
  checks.replaceChildren();
  $('#res-head').textContent = 'Integridad del informe (sin piedra en HCS)';
  const report = uploaded || (await (await fetch(`/api/reports/${hash}`)).json().catch(() => null));
  if (!report) return check(false, 'Informe no encontrado');
  const h = await reportHash(report);
  check(h === hash, h === hash ? 'El SHA-256 del informe coincide con su identificador' : 'El SHA-256 no coincide', h);
  check('pending', 'Esta piedra aún no está grabada en HCS', 'Cuando el servidor tenga llaves de Hedera, se grabará el hash en un tema y podrás verificarla aquí con tema y secuencia.');
}

$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (f.size > 5_000_000) return toast('error', 'Archivo demasiado grande', 'Máximo 5 MB.');
  try {
    uploaded = JSON.parse(await f.text());
    toast('info', 'Informe cargado', `${f.name} · se comparará con la piedra.`);
  } catch {
    toast('error', 'El archivo no es JSON', 'Sube el informe descargado de Audithor.');
  }
});
$('#vform').addEventListener('submit', (e) => {
  e.preventDefault();
  const topic = $('#topic').value.trim();
  const seq = $('#seq').value.trim();
  if (!ID.test(topic) || !/^\d{1,12}$/.test(seq) || seq === '0') return toast('error', 'Datos inválidos', 'Tema en formato 0.0.x y secuencia entera positiva.');
  history.replaceState(null, '', `?topic=${topic}&seq=${seq}`);
  verify(topic, seq);
});

(async () => {
  await boot();
  try {
    const cfg = await (await fetch('/api/config')).json();
    if (MIRRORS[cfg.network]) network = cfg.network;
    if (cfg.hcs?.topicId && !params.get('topic')) $('#topic').value = cfg.hcs.topicId;
  } catch {
    /* el verificador funciona igual con testnet */
  }
  for (const n of document.querySelectorAll('[data-mirror]')) n.textContent = MIRRORS[network];
  const t = params.get('topic');
  const s = params.get('seq');
  const h = params.get('hash');
  if (t && s && ID.test(t) && /^\d+$/.test(s)) {
    $('#topic').value = t;
    $('#seq').value = s;
    verify(t, s);
  } else if (h && /^[0-9a-f]{64}$/.test(h)) verifyLocal(h);
})();
