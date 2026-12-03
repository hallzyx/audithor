// Almacén en disco (JSON) para informes y su estado de certificación. Sin base de datos:
// suficiente para el MVP y portable a un volumen de Docker. Escrituras atómicas (tmp + rename).
import { mkdir, readFile, writeFile, rename, readdir } from 'node:fs/promises';
import path from 'node:path';
import { isSha256Hex } from './lib/ids.js';

export class Store {
  constructor(dir) {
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
    this.index = await readJson(this.indexFile, []);
    this.state = await readJson(this.stateFile, {});
    // Reconstruye el índice si falta (p. ej. volumen copiado a mano)
    if (!this.index.length) {
      for (const f of await readdir(this.reportsDir)) {
        if (!f.endsWith('.json')) continue;
        const r = await readJson(path.join(this.reportsDir, f), null);
        if (r?.integrity?.hash) this.index.push(entryOf(r, {}));
      }
    }
    return this;
  }

  #serial(fn) {
    const p = this.chain.then(fn, fn);
    this.chain = p.catch(() => {});
    return p;
  }

  saveReport(report, meta = {}) {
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

  updateEntry(hash, patch) {
    return this.#serial(async () => {
      const e = this.index.find((x) => x.hash === hash);
      if (!e) return null;
      Object.assign(e, patch);
      await atomicWrite(this.indexFile, JSON.stringify(this.index));
      return e;
    });
  }

  async getReport(hash) {
    if (!isSha256Hex(hash)) return null;
    return readJson(path.join(this.reportsDir, `${hash}.json`), null);
  }
  getEntry(hash) {
    return this.index.find((x) => x.hash === hash) || null;
  }
  entriesFor(account) {
    return this.index.filter((x) => x.account === account).sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  }
  hasAuditFor(account) {
    return this.index.some((x) => x.account === account);
  }
  /** Salón de Piedras: última piedra por cuenta, solo cuentas que aceptaron aparecer (opt-in). */
  hall() {
    const latest = new Map();
    for (const e of this.index) {
      if (!e.listed) continue;
      const cur = latest.get(e.account);
      if (!cur || e.generatedAt > cur.generatedAt) latest.set(e.account, e);
    }
    const order = { verified: 0, partial: 1, suspect: 2, none: 3 };
    return [...latest.values()].sort((a, b) => order[a.verdict] - order[b.verdict] || (b.score ?? -1) - (a.score ?? -1) || b.generatedAt.localeCompare(a.generatedAt));
  }
  async setState(patch) {
    return this.#serial(async () => {
      Object.assign(this.state, patch);
      await atomicWrite(this.stateFile, JSON.stringify(this.state, null, 2));
      return this.state;
    });
  }
}

function entryOf(r, meta) {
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

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}
async function atomicWrite(file, data) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, file);
}
