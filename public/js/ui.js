// Mini design system de las pantallas de producto (todas menos la landing).
// Shell (cabecera con EN|ES y menú móvil), toasts, modal y drawer (bottom sheet en móvil) sobre <dialog>,
// copia al portapapeles y mapeo de códigos de error de la API → textos localizados.
import { $, $$, el, icon, injectSprite } from './common.js';
import { initI18n, setLang, t, has, applyDom } from './i18n.js';

export { $, $$, el, icon };
export { t } from './i18n.js';

export async function initShell() {
  await Promise.all([initI18n(), injectSprite()]);
  const page = document.body.dataset.page;
  for (const a of $$('[data-nav]')) if (a.dataset.nav === page) a.setAttribute('aria-current', 'page');
  for (const b of $$('[data-lang]')) b.addEventListener('click', () => setLang(b.dataset.lang));
  const menuBtn = $('#menu-btn');
  const nav = $('#app-nav');
  if (menuBtn && nav) {
    const close = () => (menuBtn.setAttribute('aria-expanded', 'false'), nav.classList.remove('is-open'));
    menuBtn.addEventListener('click', () => {
      const open = menuBtn.getAttribute('aria-expanded') !== 'true';
      menuBtn.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('is-open', open);
      if (open) nav.querySelector('a')?.focus();
    });
    document.addEventListener('keydown', (e) => e.key === 'Escape' && nav.classList.contains('is-open') && (close(), menuBtn.focus()));
    document.addEventListener('click', (e) => nav.classList.contains('is-open') && !e.target.closest('.app-head') && close());
  }
  for (const cb of $$('[data-sound-toggle]')) {
    cb.checked = soundEnabled();
    cb.addEventListener('change', () => localStorage.setItem('aud-sound', cb.checked ? 'on' : 'off'));
  }
  document.addEventListener('click', onCopyClick);
}

export const soundEnabled = () => localStorage.getItem('aud-sound') === 'on';
export const onLang = (fn) => document.addEventListener('aud:lang', fn);

// ---------------------------------------------------------------- toasts
let region;
export function toast(kind, title, msg = '') {
  if (!region) {
    region = el('div', { class: 'aud-toasts app-toasts' });
    document.body.append(region);
  }
  const ic = { success: 'sello', warning: 'grieta', error: 'runa-isa', info: 'cuervo' }[kind] || 'cuervo';
  const close = el('button', { class: 'aud-toast__close', type: 'button', 'aria-label': t('common.close') }, '✕');
  const n = el('div', { class: `aud-toast aud-toast--${kind}`, role: kind === 'error' ? 'alert' : 'status' }, icon(ic), el('div', {}, el('p', { class: 'aud-toast__title' }, title), msg ? el('p', { class: 'aud-toast__msg' }, msg) : null), close);
  close.addEventListener('click', () => n.remove());
  region.append(n);
  setTimeout(() => n.remove(), kind === 'error' ? 9000 : 5000);
}

// ---------------------------------------------------------------- copiar
async function onCopyClick(e) {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  const label = b.querySelector('[data-copy-label]') || b;
  const prev = label.textContent;
  try {
    await navigator.clipboard.writeText(b.dataset.copy);
    label.textContent = t('common.copied');
  } catch {
    label.textContent = t('common.copyFailed');
  }
  setTimeout(() => (label.textContent = prev), 1600);
}
export function copyButton(value, text = t('common.copy'), cls = 'aud-btn aud-btn--sm') {
  return el('button', { type: 'button', class: cls, 'data-copy': value }, icon('runa-ansuz'), el('span', { 'data-copy-label': '' }, text));
}
/** Valor largo (hash, id) truncado + botón copiar */
export function copyable(value, shown = value) {
  return el('span', { class: 'copyable' }, el('span', { class: 'aud-mono', title: value }, shown), el('button', { type: 'button', class: 'copyable__btn', 'data-copy': value, 'aria-label': t('common.copyFull') }, el('span', { 'data-copy-label': '' }, t('common.copy'))));
}

// ---------------------------------------------------------------- dialog: modal y drawer
// Modal = acción con decisión (compartir, verificar, descargar, re-auditar).
// Drawer = detalle consultable sin perder contexto (contraparte, hallazgo). En móvil ambos son bottom sheets.
function dialog(kind, { title, subtitle, body, actions, onClose, label }) {
  const d = el('dialog', { class: `sheet sheet--${kind}`, 'aria-labelledby': 'sheet-title' });
  const closeBtn = el('button', { type: 'button', class: 'sheet__close', 'aria-label': t('common.close') }, '✕');
  d.append(
    el('div', { class: 'sheet__grip', 'aria-hidden': 'true' }),
    el('header', { class: 'sheet__head' }, el('div', {}, label ? el('p', { class: 'sheet__label' }, label) : null, el('h2', { class: 'sheet__title', id: 'sheet-title' }, title), subtitle ? el('p', { class: 'sheet__sub' }, subtitle) : null), closeBtn),
    el('div', { class: 'sheet__body' }, body),
  );
  if (actions?.length) d.append(el('footer', { class: 'sheet__foot' }, actions));
  closeBtn.addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => e.target === d && d.close()); // clic en el fondo
  d.addEventListener('close', () => (d.remove(), onClose?.()));
  for (const old of $$('dialog.sheet[open]')) old.close();
  document.body.append(d);
  d.showModal();
  return d;
}
export const openModal = (o) => dialog('modal', o);
export const openDrawer = (o) => dialog('drawer', o);

// ---------------------------------------------------------------- errores de la API
/** Mapea {error:{code}} (o un 402 x402) a texto localizado; nunca cambia los códigos del servidor. */
export function apiErrorText(res) {
  if (!res) return { title: t('errors.network.title'), msg: t('errors.network.msg') };
  if (res.status === 402) return { title: t('errors.payment_required.title'), msg: t('errors.payment_required.msg') };
  const code = res.data?.error?.code;
  if (code && has(`errors.${code}.title`)) return { title: t(`errors.${code}.title`), msg: t(`errors.${code}.msg`) };
  return { title: t('errors.internal.title'), msg: t('errors.internal.msg') };
}
export async function api(path, opts = {}) {
  try {
    const res = await fetch(path, { headers: { accept: 'application/json', ...(opts.body ? { 'content-type': 'application/json' } : {}) }, ...opts });
    let data = null;
    try {
      data = await res.json();
    } catch {
      /* noop */
    }
    return { ok: res.ok, status: res.status, data, headers: res.headers };
  } catch {
    return { ok: false, status: 0, data: null, network: true };
  }
}

/** Estado de error / vacío reutilizable (voz Bonk en el titular, Skald en la explicación). */
export function stateBlock({ art = 'piedra', title, text, actions = [], code, level = 'h1' }) {
  return el(
    'div',
    { class: 'state' },
    code ? el('p', { class: 'state__code', 'aria-hidden': 'true' }, code) : el('div', { class: 'state__art', 'aria-hidden': 'true' }, icon(art)),
    el(level, { class: 'state__title' }, title),
    text ? el('p', { class: 'state__text' }, text) : null,
    actions.length ? el('div', { class: 'state__actions' }, actions) : null,
  );
}

export { applyDom };
