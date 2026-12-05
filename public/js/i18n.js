// Mini i18n sin dependencias. EN por defecto, ES como alternativa.
// Orden de elección: ?lang= → localStorage('aud-lang') → navigator.language (solo como sugerencia: es* → es) → en.
// Claves estables con puntos ("report.tabs.graph"); plurales como objetos {one, other} resueltos con Intl.PluralRules.
// Interpolación: "{name}". Nunca se inyecta HTML: applyDom usa textContent y atributos.
export const LANGS = ['en', 'es'];
const STORE = 'aud-lang';
const LOCALE = { en: 'en-US', es: 'es-ES' };

let lang = 'en';
let dict = {};
let base = {};
const cache = {};

export function detectLang() {
  const q = new URLSearchParams(location.search).get('lang');
  if (q && LANGS.includes(q)) {
    try {
      localStorage.setItem(STORE, q);
    } catch {
      /* modo privado */
    }
    return q;
  }
  let saved = null;
  try {
    saved = localStorage.getItem(STORE);
  } catch {
    /* noop */
  }
  if (LANGS.includes(saved)) return saved;
  return /^es\b/i.test(navigator.language || '') ? 'es' : 'en';
}

async function load(l) {
  if (!cache[l]) cache[l] = fetch(`/locales/${l}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return cache[l];
}

export async function initI18n() {
  lang = detectLang();
  [base, dict] = await Promise.all([load('en'), load(lang)]);
  document.documentElement.lang = lang;
  applyDom();
  return lang;
}

export async function setLang(l) {
  if (!LANGS.includes(l) || l === lang) return;
  lang = l;
  try {
    localStorage.setItem(STORE, l);
  } catch {
    /* noop */
  }
  dict = await load(l);
  document.documentElement.lang = l;
  const u = new URL(location.href);
  if (u.searchParams.has('lang')) {
    u.searchParams.delete('lang');
    history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  }
  applyDom();
  document.dispatchEvent(new CustomEvent('aud:lang', { detail: { lang: l } }));
}

export const getLang = () => lang;
export const locale = () => LOCALE[lang];

const dig = (o, key) => key.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const plural = (n) => new Intl.PluralRules(LOCALE[lang]).select(Number(n));

/** t('report.clients', {count: 1}) → "1 account paid" / "1 cuenta pagó" */
export function t(key, params = {}) {
  let v = dig(dict, key);
  if (v == null) v = dig(base, key);
  if (v == null) return key;
  if (typeof v === 'object') v = v[plural(params.count ?? 0)] ?? v.other ?? '';
  return String(v).replace(/\{(\w+)\}/g, (m, k) => (params[k] == null ? m : String(params[k])));
}
/** ¿Existe la clave? (para mapear códigos de error sin mostrar claves crudas) */
export const has = (key) => dig(dict, key) != null || dig(base, key) != null;

/** Traduce el DOM estático: data-i18n (texto) y data-i18n-attr="aria-label:clave;placeholder:clave". */
export function applyDom(root = document) {
  for (const n of root.querySelectorAll('[data-i18n]')) n.textContent = t(n.dataset.i18n);
  for (const n of root.querySelectorAll('[data-i18n-attr]')) {
    for (const pair of n.dataset.i18nAttr.split(';')) {
      const [attr, key] = pair.split(':').map((s) => s.trim());
      if (attr && key) n.setAttribute(attr, t(key));
    }
  }
  const title = document.querySelector('title[data-i18n-title]');
  if (title) document.title = `${t(title.dataset.i18nTitle)} · Audithor`;
  for (const b of root.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
}

// ---------------------------------------------------------------- formato por idioma
const nfCache = new Map();
function nf(min, max) {
  const k = `${lang}|${min}|${max}`;
  if (!nfCache.has(k)) nfCache.set(k, new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: min, maximumFractionDigits: max }));
  return nfCache.get(k);
}
export const fmtNum = (n, d = 2) => (n === null || n === undefined || Number.isNaN(n) ? '—' : nf(0, d).format(n));
export const fmtPct = (n) => (n === null || n === undefined ? '—' : lang === 'es' ? `${nf(0, 1).format(n)} %` : `${nf(0, 1).format(n)}%`);
export function fmtDate(iso, opts = { year: 'numeric', month: 'short', day: 'numeric' }) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat(LOCALE[lang], { timeZone: 'UTC', ...opts }).format(new Date(iso));
}
export function fmtDateTime(iso) {
  if (!iso) return '—';
  return `${new Intl.DateTimeFormat(LOCALE[lang], { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))} UTC`;
}
/** "1 min", "3 h", "2 days" a partir de minutos */
export function fmtDuration(min) {
  if (min < 120) return t('units.min', { n: fmtNum(min, 0) });
  if (min < 48 * 60) return t('units.h', { n: fmtNum(Math.round(min / 60), 0) });
  const d = Math.round(min / 1440);
  return t('units.days', { count: d, n: fmtNum(d, 0) });
}
