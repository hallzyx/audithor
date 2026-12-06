// Domain layer over Mirror Node. The audit engine only talks to this interface,
// which allows testing it with in-memory fixtures (test/fixtures) without network.
//
// Interfaz Ledger:
//   account(id)                         -> {id, createdTs, key, keyType, deleted, balance} | null
//   agentTransactions(id, fromTs, opts) -> {items: Tx[], truncated}
//   firstCredits(id, n)                 -> Tx[] (oldest credits, ascending order)
//   recentTransactions(id, n)           -> Tx[] (most recent, descending order)
//   accountsByKey(key)                  -> string[]
//   token(id)                           -> {id, symbol, decimals} | null
// Tx = /api/v1/transactions object exactly as Mirror Node returns it.

import type { MirrorClient } from './mirror.js';
import type { RequestOpts } from '../types.js';

export class MirrorLedger {
  c: MirrorClient;
  opts: RequestOpts;

  constructor(client: MirrorClient, { budget, signal }: RequestOpts = {}) {
    this.c = client;
    this.opts = { budget, signal };
  }

  async account(id) {
    const a = await this.c.get(`/api/v1/accounts/${id}?transactions=false`, this.opts);
    if (!a) return null;
    return {
      id: a.account,
      createdTs: a.created_timestamp || null,
      key: a.key?.key || null,
      keyType: a.key?._type || null,
      deleted: Boolean(a.deleted),
      balance: a.balance?.balance ?? null,
      evmAddress: a.evm_address || null,
      memo: a.memo || '',
    };
  }

  async agentTransactions(id, fromTs, { maxPages = 20 } = {}) {
    const q = `/api/v1/transactions?account.id=${id}&timestamp=gte:${fromTs}&order=desc&limit=100`;
    return this.c.paginate(q, 'transactions', { maxPages, ...this.opts });
  }

  async firstCredits(id, n = 25) {
    const lim = Math.max(1, Math.min(100, n));
    const r = await this.c.get(`/api/v1/transactions?account.id=${id}&type=credit&order=asc&limit=${lim}`, this.opts);
    return r?.transactions || [];
  }

  async recentTransactions(id, n = 100) {
    const lim = Math.max(1, Math.min(100, n));
    const r = await this.c.get(`/api/v1/transactions?account.id=${id}&order=desc&limit=${lim}`, this.opts);
    return r?.transactions || [];
  }

  async accountsByKey(key) {
    if (!key || !/^[0-9a-f]{64,70}$/i.test(key)) return [];
    const r = await this.c.get(`/api/v1/accounts?account.publickey=${key}&limit=25&balance=false`, this.opts);
    return (r?.accounts || []).map((a) => a.account);
  }

  async token(id) {
    const t = await this.c.get(`/api/v1/tokens/${id}`, this.opts);
    if (!t) return null;
    return { id: t.token_id, symbol: t.symbol || t.name || id, decimals: Number(t.decimals) || 0, type: t.type };
  }
}
