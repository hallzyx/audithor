// On-disk (JSON) store for reports and their certification state. No database:
// enough for the MVP and portable to a Docker volume. Atomic writes (tmp + rename).
import { mkdir, readFile, writeFile, rename, readdir } from 'node:fs/promises';
import path from 'node:path';
import { isSha256Hex } from './lib/ids.js';
import type { IndexEntry, Report } from './types.js';

/** Persistent server state (created HCS topic, etc.). */
export interface StoreState {
  topicId?: string;
  topicCreatedAt?: string;
  [k: string]: unknown;
}

/** On-disk JSON store with serialized writes. */
export class Store {
  dir: string;
  reportsDir: string;
  indexFile: string;
  stateFile: string;
  index: IndexEntry[];
  state: StoreState;
  chain: Promise<unknown>;

  constructor(dir: string) {
    this.dir = dir;
    this.reportsDir = path.join(dir, 'reports');
    this.indexFile = path.join(dir, 'index.json');
    this.stateFile = path.join(dir, 'state.json');
    this.index = [];
    this.state = {};
    this.chain = Promise.resolve();
  }

  async init() {
    await mkdir(this.reportsDir, { recursive: true });
    this.index = await readJson<IndexEntry[]>(this.indexFile, []);
    this.state = await readJson<StoreState>(this.stateFile, {});
    // Rebuilds the index if missing (e.g. volume copied by hand)
    if (!this.index.length) {
      for (const f of await readdir(this.reportsDir)) {
        if (!f.endsWith('.json')) continue;
        const r = await readJson<Report | null>(path.join(this.reportsDir, f), null);
        if (r?.integrity?.hash) this.index.push(entryOf(r, {}));
      }
    }
    return this;
  }

  #serial<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.chain.then(fn, fn);
    this.chain = p.catch(() => {});
    return p;
  }

  saveReport(report: Report, meta: EntryMeta = {}) {
    return this.#serial(async () => {
      const hash = report.integrity.hash;
      await atomicWrite(path.join(this.reportsDir, `${hash}.json`), JSON.stringify(report));
      const e = entryOf(report, meta);
      this.index = this.index.filter((x) => x.hash !== hash);
      this.index.push(e);
      await atomicWrite(this.indexFile, JSON.stringify(this.index));
      return e;
    });
  }

  updateEntry(hash: string, patch: Partial<IndexEntry>) {
    return this.#serial(async () => {
      const e = this.index.find((x) => x.hash === hash);
      if (!e) return null;
      Object.assign(e, patch);
      await atomicWrite(this.indexFile, JSON.stringify(this.index));
      return e;
    });
  }

  async getReport(hash: string): Promise<Report | null> {
    if (!isSha256Hex(hash)) return null;
    return readJson<Report | null>(path.join(this.reportsDir, `${hash}.json`), null);
  }
  getEntry(hash: string): IndexEntry | null {
    return this.index.find((x) => x.hash === hash) || null;
  }
  entriesFor(account: string): IndexEntry[] {
    return this.index.filter((x) => x.account === account).sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  }
  hasAuditFor(account: string): boolean {
    return this.index.some((x) => x.account === account);
  }
  /** Hall of Stones: latest stone per account, only accounts that opted in to be listed. */
  hall(): IndexEntry[] {
    const latest = new Map<string, IndexEntry>();
    for (const e of this.index) {
      if (!e.listed) continue;
      const cur = latest.get(e.account);
      if (!cur || e.generatedAt > cur.generatedAt) latest.set(e.account, e);
    }
    const order: Record<string, number> = { verified: 0, partial: 1, suspect: 2, none: 3 };
    return [...latest.values()].sort((a, b) => order[a.verdict] - order[b.verdict] || (b.score ?? -1) - (a.score ?? -1) || b.generatedAt.localeCompare(a.generatedAt));
  }
  async setState(patch: Partial<StoreState>) {
    return this.#serial(async () => {
      Object.assign(this.state, patch);
      await atomicWrite(this.stateFile, JSON.stringify(this.state, null, 2));
      return this.state;
    });
  }
}

/** Optional metadata when saving a report. */
export interface EntryMeta {
  listed?: boolean;
  payment?: Record<string, unknown> | null;
  cert?: IndexEntry['cert'];
}

function entryOf(r: Report, meta: EntryMeta): IndexEntry {
  return {
    hash: r.integrity.hash,
    account: r.subject.account,
    verdict: r.verdict.code,
    score: r.verdict.score,
    thirdPct: r.metrics.pct.third,
    linkedPct: r.metrics.pct.linked,
    income: r.metrics.income,
    asset: r.metrics.primaryAsset.symbol,
    generatedAt: r.generatedAt,
    windowFrom: r.window.from,
    windowTo: r.window.to,
    listed: Boolean(meta.listed),
    payment: meta.payment || null,
    cert: meta.cert || { status: 'pending_config' },
  };
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}
async function atomicWrite(file: string, data: string) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, file);
}
