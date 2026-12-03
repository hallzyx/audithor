// Cliente de Mirror Node: paginación acotada, caché con TTL, reintentos con backoff,
// límite de concurrencia y presupuesto de peticiones por auditoría.
// Anti-SSRF: solo se piden rutas /api/v1/... sobre el host configurado; los `links.next`
// que devuelve el Mirror Node se validan antes de seguirlos.

export class MirrorError extends Error {
  constructor(message, { status = 0, code = 'mirror_error' } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export class BudgetExceeded extends Error {
  constructor() {
    super('Presupuesto de peticiones a Mirror Node agotado');
    this.code = 'budget_exceeded';
  }
}

class TtlCache {
  constructor(max = 2000, ttlMs = 5 * 60_000) {
    this.max = max;
    this.ttl = ttlMs;
    this.map = new Map();
  }
  get(k) {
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
  set(k, v) {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value);
    this.map.set(k, { v, exp: Date.now() + this.ttl });
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class MirrorClient {
  /**
   * @param {{baseUrl: string, fetchImpl?: typeof fetch, timeoutMs?: number, retries?: number, concurrency?: number, cacheTtlMs?: number}} o
   */
  constructor({ baseUrl, fetchImpl = globalThis.fetch, timeoutMs = 10_000, retries = 3, concurrency = 6, cacheTtlMs = 5 * 60_000 }) {
    this.base = new URL(baseUrl);
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.retries = retries;
    this.cache = new TtlCache(3000, cacheTtlMs);
    this.max = concurrency;
    this.active = 0;
    this.queue = [];
    this.requests = 0; // peticiones de red reales (para métricas)
  }

  async #slot() {
    if (this.active < this.max) {
      this.active++;
      return;
    }
    await new Promise((r) => this.queue.push(r));
    this.active++;
  }
  #release() {
    this.active--;
    const next = this.queue.shift();
    if (next) next();
  }

  #url(pathAndQuery) {
    if (typeof pathAndQuery !== 'string' || !pathAndQuery.startsWith('/api/v1/') || pathAndQuery.includes('..') || /[\s\\]/.test(pathAndQuery)) {
      throw new MirrorError(`Ruta de Mirror Node no permitida: ${String(pathAndQuery).slice(0, 80)}`, { code: 'bad_path' });
    }
    const u = new URL(pathAndQuery, this.base);
    if (u.origin !== this.base.origin) throw new MirrorError('Origen no permitido', { code: 'bad_path' });
    return u;
  }

  /** GET JSON con caché. Devuelve null si 404. `budget` opcional ({used, max}). */
  async get(pathAndQuery, { budget, signal } = {}) {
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
      let lastErr;
      for (let attempt = 0; attempt <= this.retries; attempt++) {
        if (signal?.aborted) throw new MirrorError('Auditoría cancelada por tiempo', { code: 'timeout' });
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
            lastErr = new MirrorError(`Mirror Node respondió ${res.status}`, { status: res.status, code: 'mirror_unavailable' });
            const ra = Number(res.headers.get('retry-after'));
            await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 5000) : 300 * 2 ** attempt + Math.random() * 200);
            continue;
          }
          if (!res.ok) throw new MirrorError(`Mirror Node respondió ${res.status}`, { status: res.status, code: 'mirror_bad_request' });
          const text = await res.text();
          if (text.length > 5_000_000) throw new MirrorError('Respuesta de Mirror Node demasiado grande', { code: 'too_large' });
          const json = JSON.parse(text);
          this.cache.set(key, json);
          return json;
        } catch (e) {
          if (e instanceof MirrorError && e.code !== 'mirror_unavailable') throw e;
          if (signal?.aborted) throw new MirrorError('Auditoría cancelada por tiempo', { code: 'timeout' });
          lastErr = e instanceof MirrorError ? e : new MirrorError(`Mirror Node no respondió: ${e.message}`, { code: 'mirror_unavailable' });
          await sleep(300 * 2 ** attempt + Math.random() * 200);
        }
      }
      throw lastErr;
    } finally {
      this.#release();
    }
  }

  /**
   * Recorre páginas siguiendo links.next hasta maxPages. Devuelve {items, truncated}.
   * @param {string} firstPath
   * @param {string} field  clave del arreglo en la respuesta (p. ej. 'transactions')
   */
  async paginate(firstPath, field, { maxPages = 5, budget, signal, stopWhen } = {}) {
    const items = [];
    let next = firstPath;
    let pages = 0;
    let truncated = false;
    while (next) {
      if (pages >= maxPages) {
        truncated = true;
        break;
      }
      let page;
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
