import { $, $$, el, api, toast, boot } from './common.js';
import { hallCard, emptyHall } from './hall-card.js';
import { mountVerdictScene, playVerdict } from '/brand/motion/bonk.js';

const ID_RE = /^0\.0\.\d{1,12}(?:-[a-z]{5})?$/i;
const ENS_RE = /^0-0-\d{1,12}(\.[a-z0-9-]+)+\.eth$/i;
const form = $('#audit-form');
const input = $('#account');
const err = $('#account-error');
const errText = $('#account-error-text');
const btn = $('#audit-btn');

function showError(msg) {
  errText.textContent = msg;
  err.hidden = false;
  input.setAttribute('aria-invalid', 'true');
}
function clearError() {
  err.hidden = true;
  input.setAttribute('aria-invalid', 'false');
}
input.addEventListener('input', () => {
  const v = input.value.trim();
  if (!v || ID_RE.test(v) || ENS_RE.test(v) || /^[\d.]*$/.test(v) || /^[0-9a-z.-]*$/i.test(v)) clearError();
  else showError('Eso no es una cuenta Hedera. Usa el formato 0.0.12345.');
});

const steps = $$('#steps li');
let stepTimer;
function runSteps() {
  let i = 0;
  const texts = ['Huginn y Muninn están leyendo…', 'Separando el trigo de Loki.', 'El Thing delibera.', 'Cincel en mano.'];
  const tick = () => {
    steps.forEach((s, k) => {
      s.classList.toggle('is-done', k < i);
      s.classList.toggle('is-active', k === i);
    });
    $('#progress-text').textContent = texts[i];
    if (i < steps.length - 1) stepTimer = setTimeout(() => (i++, tick()), [2500, 4000, 3000][i]);
  };
  tick();
}
function busy(on) {
  btn.disabled = on;
  btn.toggleAttribute('aria-busy', on);
  btn.querySelector('span').textContent = on ? 'Juzgando…' : 'Auditar';
  if (on && !btn.querySelector('.aud-btn__spinner')) btn.prepend(el('span', { class: 'aud-btn__spinner', 'aria-hidden': 'true' }));
  if (!on) btn.querySelector('.aud-btn__spinner')?.remove();
  $('#progress').hidden = !on;
  if (on) runSteps();
  else clearTimeout(stepTimer);
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const account = input.value.trim().toLowerCase();
  if (!ID_RE.test(account) && !ENS_RE.test(account)) {
    showError('Eso no es una cuenta Hedera. Usa el formato 0.0.12345.');
    input.focus();
    return;
  }
  if (!$('#consent').checked) {
    toast('warning', 'Falta tu confirmación', 'Confirma que la cuenta es tuya o que tienes permiso para auditarla.');
    $('#consent').focus();
    return;
  }
  const owners = $('#owners').value.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  if (owners.some((o) => !ID_RE.test(o))) {
    toast('error', 'Cuenta del dueño inválida', 'Usa el formato 0.0.12345, separadas por comas.');
    $('#owners').focus();
    return;
  }
  $('#paywall').hidden = true;
  busy(true);
  const res = await api('/api/audits', { method: 'POST', body: JSON.stringify({ account, owners, consent: true, listed: $('#listed').checked }) }).catch(() => ({ ok: false, status: 0, data: null }));
  busy(false);
  if (res.status === 201) {
    sessionStorage.setItem('aud-play', res.data.hash);
    if (res.data.certificate?.status === 'published') sessionStorage.setItem('aud-toast-hcs', `${res.data.certificate.topicId}|${res.data.certificate.sequence}`);
    location.assign(`/informe/${res.data.hash}`);
    return;
  }
  if (res.status === 402) {
    const acc = res.data?.accepts?.[0];
    $('#paywall-text').textContent = `${res.data?.message || 'Pago requerido.'} Destino: ${acc?.payTo} · red ${acc?.network}.`;
    $('#paywall-cmd').textContent = `PAYER_ACCOUNT_ID=0.0.x PAYER_PRIVATE_KEY=… \\\n  node scripts/pay-and-audit.mjs ${account} --api ${location.origin}`;
    $('#paywall').hidden = false;
    $('#paywall').focus();
    return;
  }
  const msg = res.data?.error?.message || (res.status === 0 ? 'Mirror Node no respondió. No se cobró nada. Reintenta en unos segundos.' : 'El martillo se resbaló. Algo falló de nuestro lado. No se cobró nada.');
  if (res.data?.error?.code === 'not_found' || res.data?.error?.code === 'bad_account') showError(msg);
  toast('error', res.status === 404 ? 'Cuenta no encontrada' : res.status === 429 ? 'Demasiadas solicitudes' : 'No se pudo completar el juicio', msg);
});

// Escena decorativa del hero
const hero = $('#hero-scene');
if (hero && getComputedStyle(hero.parentElement).display !== 'none') {
  const sc = mountVerdictScene(hero, 'verified');
  setTimeout(() => playVerdict(sc, 'verified', { announce: false }), 400);
}

(async () => {
  await boot();
  const { ok, data } = await api('/api/hall');
  const box = $('#recent');
  if (!ok || !data.stones.length) return box.append(emptyHall());
  box.append(el('ul', { class: 'hall' }, data.stones.slice(0, 6).map((s) => hallCard(s))));
  box.append(el('p', { style: 'margin-top:1rem' }, el('a', { class: 'aud-link', href: '/salon' }, 'Ver el Salón de Piedras completo')));
})();
