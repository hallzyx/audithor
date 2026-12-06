// SYNTHETIC DATA FOR UNIT TESTS ONLY.
// Builds transactions with the same shape as Mirror Node /api/v1/transactions
// (including fees to node 0.0.3 and to 0.0.98) to exercise the engine without network.
// None of this data appears in real reports or in the demo.

export const NOW_SEC = 1796000000; // fixed so tests are deterministic
export const NOW_MS = NOW_SEC * 1000;
const FEE = 100000; // 0,001 HBAR
const DAY = 86400;

export class SyntheticLedger {
  constructor() {
    this.accounts = new Map();
    this.txs = [];
    this.seq = 0;
    this.tokens = new Map();
  }
  addAccount(id, { createdDaysAgo = 365, key = `k-${id}`, createdSec } = {}) {
    this.accounts.set(id, { id, createdTs: `${createdSec ?? NOW_SEC - createdDaysAgo * DAY}.000000000`, key: key ? keyHex(key) : null, keyType: 'ED25519', deleted: false, balance: 0 });
    return id;
  }
  addToken(id, symbol, decimals) {
    this.tokens.set(id, { id, symbol, decimals });
  }
  /** Simple transfer from->to. `payer` pays the fee (defaults to from). */
  transfer({ from, to, amount, daysAgo = 1, payer = from, token = null, sec }) {
    const t = sec ?? NOW_SEC - daysAgo * DAY + this.seq++;
    const nanos = String(this.seq).padStart(9, '0');
    const ts = `${Math.floor(t)}.${nanos}`;
    const transfers = [];
    const add = (account, amt) => {
      const e = transfers.find((x) => x.account === account);
      if (e) e.amount += amt;
      else transfers.push({ account, amount: amt, is_approval: false });
    };
    add(payer, -FEE);
    add('0.0.3', FEE * 0.1);
    add('0.0.98', FEE * 0.9);
    const token_transfers = [];
    if (token) {
      token_transfers.push({ token_id: token, account: from, amount: -amount }, { token_id: token, account: to, amount });
    } else {
      add(from, -amount);
      add(to, amount);
    }
    const tx = {
      consensus_timestamp: ts,
      transaction_id: `${payer}-${Math.floor(t)}-${nanos}`,
      charged_tx_fee: FEE,
      name: 'CRYPTOTRANSFER',
      result: 'SUCCESS',
      transfers,
      token_transfers,
      staking_reward_transfers: [],
      memo_base64: '',
    };
    this.txs.push(tx);
    return tx;
  }
  #involves(tx, id) {
    return tx.transfers.some((t) => t.account === id) || tx.token_transfers.some((t) => t.account === id);
  }
  #credits(tx, id) {
    return tx.transfers.some((t) => t.account === id && t.amount > 0) || tx.token_transfers.some((t) => t.account === id && t.amount > 0);
  }
  // ---- interfaz Ledger
  async account(id) {
    return this.accounts.get(id) || null;
  }
  async agentTransactions(id, fromTs) {
    const items = this.txs.filter((t) => this.#involves(t, id) && Number(t.consensus_timestamp) >= Number(fromTs)).sort((a, b) => Number(b.consensus_timestamp) - Number(a.consensus_timestamp));
    return { items, truncated: false };
  }
  async firstCredits(id, n = 25) {
    return this.txs.filter((t) => this.#credits(t, id)).sort((a, b) => Number(a.consensus_timestamp) - Number(b.consensus_timestamp)).slice(0, n);
  }
  async recentTransactions(id, n = 100) {
    return this.txs.filter((t) => this.#involves(t, id)).sort((a, b) => Number(b.consensus_timestamp) - Number(a.consensus_timestamp)).slice(0, n);
  }
  async accountsByKey(key) {
    return [...this.accounts.values()].filter((a) => a.key === key).map((a) => a.id);
  }
  async token(id) {
    return this.tokens.get(id) || null;
  }
}

function keyHex(seed) {
  let h = '';
  let x = 0;
  for (const ch of seed) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  while (h.length < 64) {
    x = (x * 1103515245 + 12345) >>> 0;
    h += x.toString(16).padStart(8, '0');
  }
  return h.slice(0, 64);
}

const H = (n) => n * 1e8; // HBAR -> tinybars

/** A faucet (hub account) that funds many accounts. */
function withFaucet(L, faucet = '0.0.5000') {
  L.addAccount(faucet, { createdDaysAgo: 900 });
  for (let i = 0; i < 45; i++) {
    const id = `0.0.${90000 + i}`;
    L.addAccount(id, { createdDaysAgo: 400 });
    L.transfer({ from: faucet, to: id, amount: H(100), daysAgo: 400 - i });
  }
  return faucet;
}

/** Independent client: created by the faucet, with its own activity with several accounts. */
function independentClient(L, id, faucet, i) {
  L.addAccount(id, { createdDaysAgo: 300 });
  L.transfer({ from: faucet, to: id, amount: H(500), daysAgo: 300 });
  for (let k = 0; k < 4; k++) {
    const other = `0.0.${70000 + i * 10 + k}`;
    if (!L.accounts.has(other)) {
      L.addAccount(other, { createdDaysAgo: 350 });
      L.transfer({ from: faucet, to: other, amount: H(50), daysAgo: 349 });
    }
    L.transfer({ from: id, to: other, amount: H(3), daysAgo: 200 - k });
  }
  return id;
}

export const SCENARIOS = {
  /** Caso honesto: 5 clientes independientes, pagos repartidos. */
  honest() {
    const L = new SyntheticLedger();
    const F = withFaucet(L);
    const agent = L.addAccount('0.0.1001', { createdDaysAgo: 200 });
    L.transfer({ from: F, to: agent, amount: H(100), daysAgo: 200 });
    const clients = ['0.0.2001', '0.0.2002', '0.0.2003', '0.0.2004', '0.0.2005'].map((c, i) => independentClient(L, c, F, i));
    clients.forEach((c, i) => {
      L.transfer({ from: c, to: agent, amount: H(10 + i), daysAgo: 30 - i });
      L.transfer({ from: c, to: agent, amount: H(8), daysAgo: 10 - i });
    });
    L.transfer({ from: agent, to: '0.0.70001', amount: H(5), daysAgo: 5 }); // costo (insumo)
    return { L, agent };
  },
  /** Simple wash trading: the owner creates the agent and funds the "clients". */
  wash() {
    const L = new SyntheticLedger();
    const F = withFaucet(L);
    const owner = L.addAccount('0.0.3000', { createdDaysAgo: 100 });
    L.transfer({ from: F, to: owner, amount: H(1000), daysAgo: 100 });
    const agent = L.addAccount('0.0.3001', { createdDaysAgo: 60 });
    L.transfer({ from: owner, to: agent, amount: H(10), daysAgo: 60 });
    ['0.0.3101', '0.0.3102', '0.0.3103'].forEach((k, i) => {
      L.addAccount(k, { createdDaysAgo: 50 });
      L.transfer({ from: owner, to: k, amount: H(100), daysAgo: 50 });
      for (let j = 0; j < 4; j++) L.transfer({ from: k, to: agent, amount: H(20), daysAgo: 40 - i * 5 - j });
    });
    return { L, agent, owner };
  },
  /** Circular flow: the agent pays C and C pays it back (2 hops) + a 3-hop cycle via an intermediary. */
  circular() {
    const L = new SyntheticLedger();
    const F = withFaucet(L);
    const agent = L.addAccount('0.0.4001', { createdDaysAgo: 120 });
    L.transfer({ from: F, to: agent, amount: H(500), daysAgo: 120 });
    // ciclo directo
    const c1 = L.addAccount('0.0.4101', { createdDaysAgo: 110 });
    L.transfer({ from: F, to: c1, amount: H(5), daysAgo: 110 });
    L.transfer({ from: agent, to: c1, amount: H(100), daysAgo: 20 });
    L.transfer({ from: c1, to: agent, amount: H(99), daysAgo: 19.99 });
    // 3-hop cycle: agent -> M -> C2 -> agent (first hop outside the window)
    const m = L.addAccount('0.0.4200', { createdDaysAgo: 115 });
    L.transfer({ from: agent, to: m, amount: H(200), daysAgo: 100 });
    const c2 = L.addAccount('0.0.4102', { createdDaysAgo: 99 });
    L.transfer({ from: m, to: c2, amount: H(190), daysAgo: 99 });
    L.transfer({ from: c2, to: agent, amount: H(60), daysAgo: 15 });
    L.transfer({ from: c2, to: agent, amount: H(60), daysAgo: 14 });
    // a small third party
    const t = independentClient(L, '0.0.4300', F, 1);
    L.transfer({ from: t, to: agent, amount: H(10), daysAgo: 12 });
    return { L, agent, c1, c2 };
  },
  /** Partial: real third parties + one client funded by the owner (~40 %). */
  ownerFunded() {
    const L = new SyntheticLedger();
    const F = withFaucet(L);
    const owner = L.addAccount('0.0.5100', { createdDaysAgo: 300 });
    L.transfer({ from: F, to: owner, amount: H(1000), daysAgo: 300 });
    const agent = L.addAccount('0.0.5101', { createdDaysAgo: 200 });
    L.transfer({ from: owner, to: agent, amount: H(10), daysAgo: 200 });
    ['0.0.5201', '0.0.5202', '0.0.5203', '0.0.5204'].forEach((c, i) => {
      independentClient(L, c, F, i + 3);
      L.transfer({ from: c, to: agent, amount: H(15), daysAgo: 20 - i });
    });
    const k = L.addAccount('0.0.5300', { createdDaysAgo: 150 });
    L.transfer({ from: owner, to: k, amount: H(100), daysAgo: 150 });
    L.transfer({ from: k, to: agent, amount: H(40), daysAgo: 10 });
    return { L, agent, owner, linkedClient: k };
  },
  /** Newly created clients with no history of their own (funded by a faucet). */
  noHistory() {
    const L = new SyntheticLedger();
    const F = withFaucet(L);
    const agent = L.addAccount('0.0.6001', { createdDaysAgo: 200 });
    L.transfer({ from: F, to: agent, amount: H(10), daysAgo: 200 });
    ['0.0.6101', '0.0.6102', '0.0.6103'].forEach((c, i) => {
      L.addAccount(c, { createdSec: NOW_SEC - (10 - i) * DAY - 3600 });
      L.transfer({ from: F, to: c, amount: H(20), sec: NOW_SEC - (10 - i) * DAY - 3500 });
      L.transfer({ from: c, to: agent, amount: H(15), sec: NOW_SEC - (10 - i) * DAY });
    });
    const t = independentClient(L, '0.0.6200', F, 2);
    L.transfer({ from: t, to: agent, amount: H(15), daysAgo: 3 });
    return { L, agent };
  },
  /** Account with no income: it only spends. */
  noIncome() {
    const L = new SyntheticLedger();
    const F = withFaucet(L);
    const agent = L.addAccount('0.0.7001', { createdDaysAgo: 30 });
    L.transfer({ from: F, to: agent, amount: H(100), daysAgo: 200 }); // outside the window (90 d)
    L.transfer({ from: agent, to: '0.0.90001', amount: H(1), daysAgo: 5 });
    return { L, agent };
  },
  /** High concentration: one client contributes ~90 %. */
  concentration() {
    const L = new SyntheticLedger();
    const F = withFaucet(L);
    const agent = L.addAccount('0.0.8001', { createdDaysAgo: 200 });
    L.transfer({ from: F, to: agent, amount: H(10), daysAgo: 200 });
    ['0.0.8101', '0.0.8102', '0.0.8103', '0.0.8104'].forEach((c, i) => independentClient(L, c, F, i + 5));
    L.transfer({ from: '0.0.8101', to: agent, amount: H(300), daysAgo: 20 });
    L.transfer({ from: '0.0.8102', to: agent, amount: H(10), daysAgo: 19 });
    L.transfer({ from: '0.0.8103', to: agent, amount: H(10), daysAgo: 18 });
    L.transfer({ from: '0.0.8104', to: agent, amount: H(10), daysAgo: 17 });
    return { L, agent };
  },
  /** Client with the same public key as the agent + x402 payment via facilitator. */
  sameKeyAndX402() {
    const L = new SyntheticLedger();
    const F = withFaucet(L);
    const agent = L.addAccount('0.0.9001', { createdDaysAgo: 200, key: 'shared' });
    L.transfer({ from: F, to: agent, amount: H(10), daysAgo: 200 });
    const twin = L.addAccount('0.0.9002', { createdDaysAgo: 100, key: 'shared' });
    L.transfer({ from: F, to: twin, amount: H(100), daysAgo: 100 });
    L.transfer({ from: twin, to: agent, amount: H(50), daysAgo: 9 });
    const facilitator = '0.0.7162784';
    L.addAccount(facilitator, { createdDaysAgo: 400 });
    const c = independentClient(L, '0.0.9100', F, 7);
    L.transfer({ from: c, to: agent, amount: H(1), daysAgo: 2, payer: facilitator });
    return { L, agent, twin, facilitator, client: c };
  },
};
