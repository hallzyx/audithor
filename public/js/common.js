// Utilidades compartidas de la UI (sin dependencias). Construye DOM con textContent: nunca innerHTML con datos.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/** el('a', {href, class}, 'texto', otroNodo) */
export function el(tag, attrs = {}, ...kids) {
  const n = document.createElementNS(tag === 'svg' || tag === 'use' ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') n.setAttribute('class', v);
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) n.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return n;
}
export function icon(name, cls = 'aud-icon') {
  const s = el('svg', { class: cls, 'aria-hidden': 'true', focusable: 'false' });
  s.append(el('use', { href: `#aud-i-${name}` }));
  return s;
}
export const extLink = (href, text, cls = 'aud-link') => el('a', { href, class: cls, target: '_blank', rel: 'noopener noreferrer' }, text);

export async function injectSprite() {
  if (document.getElementById('aud-sprite')) return;
  try {
    const svg = await (await fetch('/brand/runes/sprite.svg')).text();
    const holder = document.createElement('div');
    holder.id = 'aud-sprite';
    holder.hidden = true;
    holder.setAttribute('aria-hidden', 'true');
    holder.innerHTML = svg; // recurso estático propio (mismo origen), no datos de usuario
    document.body.prepend(holder);
  } catch {
    /* sin iconos: la UI sigue funcionando */
  }
}

export async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { accept: 'application/json', ...(opts.body ? { 'content-type': 'application/json' } : {}) }, ...opts });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* noop */
  }
  return { ok: res.ok, status: res.status, data, headers: res.headers };
}

let toastRegion;
export function toast(kind, title, msg) {
  if (!toastRegion) {
    toastRegion = el('div', { class: 'aud-toasts' });
    document.body.append(toastRegion);
  }
  const ic = { success: 'sello', warning: 'grieta', error: 'runa-isa', info: 'cuervo' }[kind] || 'cuervo';
  const close = el('button', { class: 'aud-toast__close', type: 'button', 'aria-label': 'Cerrar' }, '✕');
  const t = el('div', { class: `aud-toast aud-toast--${kind}`, role: kind === 'error' ? 'alert' : 'status' }, icon(ic), el('div', {}, el('p', { class: 'aud-toast__title' }, title), el('p', { class: 'aud-toast__msg' }, msg)), close);
  close.addEventListener('click', () => t.remove());
  toastRegion.append(t);
  setTimeout(() => t.remove(), kind === 'error' ? 9000 : 5000);
}

export function wireCopy(root = document) {
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    try {
      await navigator.clipboard.writeText(b.dataset.copy);
      b.textContent = 'Copiado';
      toast('success', 'Copiado', 'El valor está en tu portapapeles.');
    } catch {
      b.textContent = 'Selecciona y copia';
    }
    setTimeout(() => (b.textContent = 'Copiar'), 1600);
  });
}
export function copyable(value, shown = value) {
  return el('span', { class: 'aud-copy' }, el('span', { class: 'aud-mono', title: value }, shown), el('button', { type: 'button', 'data-copy': value, 'aria-label': 'Copiar valor completo' }, 'Copiar'));
}

const nf = (d) => new Intl.NumberFormat('es-PE', { maximumFractionDigits: d, minimumFractionDigits: 0 });
export const fmtNum = (n, d = 2) => (n === null || n === undefined ? '—' : nf(d).format(n));
export const fmtPct = (n) => (n === null || n === undefined ? '—' : `${nf(1).format(n)} %`);
export const shortHash = (h) => (h ? `${h.slice(0, 8)}…${h.slice(-8)}` : '');
export function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)} UTC`;
}
export const tsToIso = (ts) => new Date(Number(ts) * 1000).toISOString();
export const fmtDate = (iso) => (iso ? new Date(iso).toISOString().slice(0, 10) : '—');

export const soundEnabled = () => localStorage.getItem('aud-sound') === 'on';
export function wireSoundToggle() {
  for (const cb of $$('[data-sound-toggle]')) {
    cb.checked = soundEnabled();
    cb.addEventListener('change', () => localStorage.setItem('aud-sound', cb.checked ? 'on' : 'off'));
  }
}

export const VERDICT = {
  verified: { label: 'Verificado', scene: 'Grabado', icon: 'sello', chip: 'verified' },
  partial: { label: 'Parcial', scene: 'Grieta', icon: 'grieta', chip: 'partial' },
  suspect: { label: 'Sospechoso', scene: 'Bonk', icon: 'rayo', chip: 'suspect' },
  none: { label: 'Sin dictamen', scene: null, icon: 'piedra', chip: '' },
};
export const CLASS_CHIP = {
  third: ['verified', 'Tercero'],
  linked: ['partial', 'Vinculado'],
  circular: ['suspect', 'Circular'],
  unverified: ['', 'Sin historial'],
  unanalyzed: ['', 'No analizada'],
};
export function classChip(cls) {
  const [tone, label] = CLASS_CHIP[cls] || ['', cls];
  return el('span', { class: `aud-chip ${tone ? `aud-chip--${tone} aud-chip--dot` : ''}` }, label);
}

export async function boot() {
  const page = document.body.dataset.page;
  for (const a of $$('[data-nav]')) if (a.dataset.nav === page) a.setAttribute('aria-current', 'page');
  await injectSprite();
  wireCopy();
  wireSoundToggle();
}
