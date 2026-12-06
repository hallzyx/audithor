// Mirror Node client: bounded pagination, TTL cache, retries with backoff,
// concurrency limit and per-audit request budget.
import type { RequestOpts } from '../types.js';

// Anti-SSRF: only /api/v1/... paths on the configured host are requested; the `links.next`
// returned by Mirror Node are validated before following them.

export class MirrorError extends Error {
  status: number;
  code: string;
  constructor(message: string, { status = 0, code = 'mirror_error' }: { status?: number; code?: string } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export class BudgetExceeded extends Error {
  code: string;
  constructor() {
    super('Presupuesto de peticiones a Mirror Node agotado');
    this.code = 'budget_exceeded';
  }
}

class TtlCache {
  max: number;
  ttl: number;
  map = new Map<string, { v: any; exp: number }>();
  constructor(max = 2000, ttlMs = 5 * 60_000) {
    this.max = max;
    this.ttl = ttlMs;
  }
  get(k: string): any {
    const e = this.map.get(k);
    if (!e) return undefined;
    if (e.exp < Date.now()) {
      this.map.delete(k);
      return undefined;
    }
    this.map.delete(k);
    this.map.set(k, e); // LRU
    return e.v;
  }
  set(k: string, v: any) {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value as string);
    this.map.set(k, { v, exp: Date.now() + this.ttl });
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Pagination options. */
export interface PaginateOpts extends RequestOpts {
  maxPages?: number;
  stopWhen?: (page: any[]) => boolean;
}

export class MirrorClient {
  base: URL;
  fetch: typeof fetch;
  timeoutMs: number;
  retries: number;
  cache: TtlCache;
  max: number;
  active = 0;
  queue: Array<() => void> = [];
  requests = 0; // real network requests (for metrics)

  /**
   * @param {{baseUrl: string, fetchImpl?: typeof fetch, timeoutMs?: number, retries?: number, concurrency?: number, cacheTtlMs?: number}} o
   */
  constructor({ baseUrl, fetchImpl = globalThis.fetch, timeoutMs = 10_000, retries = 3, concurrency = 6, cacheTtlMs = 5 * 60_000 }: { baseUrl: string; fetchImpl?: typeof fetch; timeoutMs?: number; retries?: number; concurrency?: number; cacheTtlMs?: number }) {
    this.base = new URL(baseUrl);
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.retries = retries;
    this.cache = new TtlCache(3000, cacheTtlMs);
    this.max = concurrency;
  }

  async #slot() {
    if (this.active < this.max) {
      this.active++;
      return;
    }
    await new Promise<void>((r) => this.queue.push(r));
    this.active++;
  }
  #release() {
    this.active--;
    const next = this.queue.shift();
    if (next) next();
  }

  #url(pathAndQuery: string) {
    if (typeof pathAndQuery !== 'string' || !pathAndQuery.startsWith('/api/v1/') || pathAndQuery.includes('..') || /[\s\\]/.test(pathAndQuery)) {
      throw new MirrorError(`Mirror Node path not allowed: ${String(pathAndQuery).slice(0, 80)}`, { code: 'bad_path' });
    }
    const u = new URL(pathAndQuery, this.base);
    if (u.origin !== this.base.origin) throw new MirrorError('Origen no permitido', { code: 'bad_path' });
    return u;
  }

  /** GET JSON with cache. Returns null on 404. Optional `budget` ({used, max}). */
  async get(pathAndQuery: string, { budget, signal }: RequestOpts = {}): Promise<any> {
    const url = this.#url(pathAndQuery);
    const key = url.pathname + url.search;
    const hit = this.cache.get(key);
    if (hit !== undefined) return hit;
    if (budget) {
      if (budget.used >= budget.max) throw new BudgetExceeded();
      budget.used++;
    }
    await this.#slot();
    try {
      let lastErr: unknown;
      for (let attempt = 0; attempt <= this.retries; attempt++) {
        if (signal?.aborted) throw new MirrorError('Audit cancelled: time limit reached', { code: 'timeout' });
        try {
          this.requests++;
          const ctrl = AbortSignal.timeout(this.timeoutMs);
          const res = await this.fetch(url, {
            headers: { accept: 'application/json', 'user-agent': 'audithor/0.1 (+mirror-reader)' },
            signal: signal ? AbortSignal.any([ctrl, signal]) : ctrl,
            redirect: 'error',
          });
          if (res.status === 404) {
            this.cache.set(key, null);
            return null;
          }
          if (res.status === 429 || res.status >= 500) {
            lastErr = new MirrorError(`Mirror Node responded ${res.status}`, { status: res.status, code: 'mirror_unavailable' });
            const ra = Number(res.headers.get('retry-after'));
            await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 5000) : 300 * 2 ** attempt + Math.random() * 200);
            continue;
          }
          if (!res.ok) throw new MirrorError(`Mirror Node responded ${res.status}`, { status: res.status, code: 'mirror_bad_request' });
          const text = await res.text();
          if (text.length > 5_000_000) throw new MirrorError('Respuesta de Mirror Node demasiado grande', { code: 'too_large' });
          const json = JSON.parse(text);
          this.cache.set(key, json);
          return json;
        } catch (e) {
          if (e instanceof MirrorError && e.code !== 'mirror_unavailable') throw e;
          if (signal?.aborted) throw new MirrorError('Audit cancelled: time limit reached', { code: 'timeout' });
          lastErr = e instanceof MirrorError ? e : new MirrorError(`Mirror Node did not respond: ${(e as Error).message}`, { code: 'mirror_unavailable' });
          await sleep(300 * 2 ** attempt + Math.random() * 200);
        }
      }
      throw lastErr;
    } finally {
      this.#release();
    }
  }

  /**
   * Walks pages following links.next up to maxPages. Returns {items, truncated}.
   * @param {string} firstPath
   * @param {string} field  array key in the response (e.g. 'transactions')
   */
  async paginate(firstPath: string, field: string, { maxPages = 5, budget, signal, stopWhen }: PaginateOpts = {}): Promise<{ items: any[]; truncated: boolean; pages: number }> {
    const items: any[] = [];
    let next: string | null = firstPath;
    let pages = 0;
    let truncated = false;
    while (next) {
      if (pages >= maxPages) {
        truncated = true;
        break;
      }
      let page: any;
      try {
        page = await this.get(next, { budget, signal });
      } catch (e) {
        if (e instanceof BudgetExceeded && items.length) {
          truncated = true;
          break;
        }
        throw e;
      }
      pages++;
      if (!page) break;
      const arr = Array.isArray(page[field]) ? page[field] : [];
      items.push(...arr);
      if (stopWhen && stopWhen(arr)) break;
      next = page.links?.next || null;
    }
    return { items, truncated, pages };
  }
}
