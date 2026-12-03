import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MirrorClient, BudgetExceeded } from '../../server/audit/mirror.js';

const fakeFetch = (pages, calls = []) => async (url) => {
  calls.push(String(url));
  const u = new URL(url);
  const body = pages[u.pathname + u.search];
  if (body === 503) return new Response('x', { status: 503 });
  if (!body) return new Response('{}', { status: 404 });
  return new Response(JSON.stringify(body), { status: 200 });
};

test('pagina siguiendo links.next con límite y caché', async () => {
  const calls = [];
  const pages = {
    '/api/v1/transactions?a=1': { transactions: [1, 2], links: { next: '/api/v1/transactions?a=2' } },
    '/api/v1/transactions?a=2': { transactions: [3], links: { next: '/api/v1/transactions?a=3' } },
    '/api/v1/transactions?a=3': { transactions: [4], links: { next: null } },
  };
  const c = new MirrorClient({ baseUrl: 'https://testnet.mirrornode.hedera.com', fetchImpl: fakeFetch(pages, calls) });
  const r = await c.paginate('/api/v1/transactions?a=1', 'transactions', { maxPages: 2 });
  assert.deepEqual(r.items, [1, 2, 3]);
  assert.equal(r.truncated, true);
  await c.get('/api/v1/transactions?a=1');
  assert.equal(calls.length, 2, 'la segunda lectura sale de caché');
});

test('anti-SSRF: rechaza rutas fuera de /api/v1 y otros orígenes', async () => {
  const c = new MirrorClient({ baseUrl: 'https://testnet.mirrornode.hedera.com', fetchImpl: fakeFetch({}) });
  for (const p of ['https://evil.com/api/v1/x', '//evil.com/api/v1/x', '/api/v1/../admin', '/other']) await assert.rejects(c.get(p), /no permitida|no permitido/i, p);
});

test('reintenta 5xx y respeta el presupuesto', async () => {
  let n = 0;
  const c = new MirrorClient({ baseUrl: 'https://testnet.mirrornode.hedera.com', retries: 2, fetchImpl: async () => (++n < 2 ? new Response('x', { status: 503 }) : new Response('{"ok":1}', { status: 200 })) });
  assert.deepEqual(await c.get('/api/v1/x'), { ok: 1 });
  const budget = { used: 0, max: 0 };
  await assert.rejects(c.get('/api/v1/y', { budget }), BudgetExceeded);
});
