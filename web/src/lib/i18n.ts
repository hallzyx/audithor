// Tiny dependency-free i18n. EN by default, ES as an alternative.
// Order: ?lang= → localStorage('aud-lang') → navigator.language (es* → es) → en.
// Dotted keys ("report.tabs.graph"); plurals as {one, other} with Intl.PluralRules; "{name}" interpolation.
import { useSyncExternalStore } from 'react';

export type Lang = 'en' | 'es';
export const LANGS: Lang[] = ['en', 'es'];
const STORE = 'aud-lang';
const LOCALE: Record<Lang, string> = { en: 'en-US', es: 'es-ES' };

type Dict = Record<string, any>;
let lang: Lang = 'en';
let dict: Dict = {};
let base: Dict = {};
let version = 0;
const cache: Partial<Record<Lang, Promise<Dict>>> = {};
const listeners = new Set<() => void>();
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};

/** Picks the initial language from the URL, local storage or the browser. */
export function detectLang(): Lang {
  const q = new URLSearchParams(location.search).get('lang');
  if (q && (LANGS as string[]).includes(q)) {
    try {
      localStorage.setItem(STORE, q);
    } catch {
      /* modo privado */
    }
    return q as Lang;
  }
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORE);
  } catch {
    /* noop */
  }
  if (saved && (LANGS as string[]).includes(saved)) return saved as Lang;
  return /^es\b/i.test(navigator.language || '') ? 'es' : 'en';
}

function load(l: Lang): Promise<Dict> {
  cache[l] ||= fetch(`/locales/${l}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return cache[l]!;
}

/** Loads the dictionaries (English base + active language). Call once before rendering. */
export async function initI18n(): Promise<Lang> {
  lang = detectLang();
  [base, dict] = await Promise.all([load('en'), load(lang)]);
  document.documentElement.lang = lang;
  emit();
  return lang;
}

/** Changes the language and notifies subscribed components. */
export async function setLang(l: Lang): Promise<void> {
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
  emit();
}

export const getLang = (): Lang => lang;
export const locale = (): string => LOCALE[lang];

const dig = (o: Dict, key: string): any => key.split('.').reduce((a: any, k) => (a == null ? a : a[k]), o);
const plural = (n: number) => new Intl.PluralRules(LOCALE[lang]).select(Number(n));

/** t('report.clients', {count: 1}) → "1 account paid" / "1 cuenta pagó". */
export function t(key: string, params: Record<string, any> = {}): string {
  let v = dig(dict, key);
  if (v == null) v = dig(base, key);
  if (v == null) return key;
  if (typeof v === 'object') v = v[plural(params.count ?? 0)] ?? v.other ?? '';
  return String(v).replace(/\{(\w+)\}/g, (m, k) => (params[k] == null ? m : String(params[k])));
}
/** Does the key exist? (to map error codes without showing raw keys). */
export const has = (key: string): boolean => dig(dict, key) != null || dig(base, key) != null;

/** Subscribes the component to language changes; returns the active language. */
export function useLang(): Lang {
  useSyncExternalStore(
    (cb) => (listeners.add(cb), () => listeners.delete(cb)),
    () => version,
  );
  return lang;
}

// ---------------------------------------------------------------- per-language formatting
const nfCache = new Map<string, Intl.NumberFormat>();
function nf(min: number, max: number) {
  const k = `${lang}|${min}|${max}`;
  if (!nfCache.has(k)) nfCache.set(k, new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: min, maximumFractionDigits: max }));
  return nfCache.get(k)!;
}
export const fmtNum = (n: number | null | undefined, d = 2): string => (n === null || n === undefined || Number.isNaN(n) ? '—' : nf(0, d).format(n));
export const fmtPct = (n: number | null | undefined): string => (n === null || n === undefined ? '—' : lang === 'es' ? `${nf(0, 1).format(n)} %` : `${nf(0, 1).format(n)}%`);
export function fmtDate(iso?: string | null, opts: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat(LOCALE[lang], { timeZone: 'UTC', ...opts }).format(new Date(iso));
}
export function fmtDateTime(iso?: string | null): string {
  if (!iso) return '—';
  return `${new Intl.DateTimeFormat(LOCALE[lang], { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))} UTC`;
}
/** "1 min", "3 h", "2 days" from minutes. */
export function fmtDuration(min: number): string {
  if (min < 120) return t('units.min', { n: fmtNum(min, 0) });
  if (min < 48 * 60) return t('units.h', { n: fmtNum(Math.round(min / 60), 0) });
  const d = Math.round(min / 1440);
  return t('units.days', { count: d, n: fmtNum(d, 0) });
}
