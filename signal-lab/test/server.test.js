import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { loadConfig } from '../src/config.js';

const T0 = Date.UTC(2026, 11, 21, 10, 0, 0);
let app;
let base;

before(async () => {
  app = createApp({ ...loadConfig({}), dbPath: ':memory:' }, { log: { error() {}, log() {} } });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => app.close());

const postJson = (path, body, headers = {}) =>
  fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('POST /api/ticks then GET /api/candles returns final candles and a live one', async () => {
  const ticks = [];
  for (let t = 0; t < 130_000; t += 500) ticks.push({ asset: 'EURUSD_otc', ts: T0 + t, price: 1.1, receivedAt: T0 + t + 100 });
  const res = await postJson('/api/ticks', { source: 'extension', sessionId: 'x', ticks });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).accepted, ticks.length);

  const c = await (await fetch(`${base}/api/candles?asset=EURUSD_otc&tf=1m`)).json();
  assert.equal(c.candles.length, 2);
  assert.equal(c.live.status, 'live');
  assert.equal(c.live.start, T0 + 120_000);
});

test('bad payload is rejected loudly and logged', async () => {
  const res = await postJson('/api/ticks', { nope: true });
  assert.equal(res.status, 400);
  const errors = await (await fetch(`${base}/api/errors`)).json();
  assert.ok(errors.some((e) => e.kind === 'bad_payload'));
});

test('writes from other websites are refused', async () => {
  const res = await postJson('/api/ticks', { source: 'x', ticks: [] }, { origin: 'https://evil.example' });
  assert.equal(res.status, 403);
  const plain = await fetch(base + '/api/ticks', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' });
  assert.equal(plain.status, 415);
});

test('CSV import endpoint rejects a bad file and accepts a good one', async () => {
  const bad = await fetch(base + '/api/import/csv', { method: 'POST', headers: { 'content-type': 'text/csv' }, body: 'a,b\n1,2' });
  assert.equal(bad.status, 400);
  const good = await fetch(base + '/api/import/csv', {
    method: 'POST', headers: { 'content-type': 'text/csv' },
    body: 'asset,timeframe,timestamp,open,high,low,close\nGOLD,5m,2026-12-21T10:05:00Z,2000,2001,1999,2000.5',
  });
  assert.equal(good.status, 200);
  assert.equal((await good.json()).accepted, 1);
});

test('market type can be overridden', async () => {
  const res = await fetch(base + '/api/assets/GOLD', {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ market_type: 'OTC' }),
  });
  assert.equal(res.status, 200);
  const status = await (await fetch(base + '/api/status')).json();
  assert.equal(status.assets.find((a) => a.asset === 'GOLD').market_type, 'OTC');
});

test('signal endpoints: strategies, log with filters, summary with counts only', async () => {
  const strategies = await (await fetch(`${base}/api/strategies`)).json();
  assert.deepEqual(strategies.strategies.map((s) => s.id), ['rsi14_meanrev', 'ema9_21_cross', 'prev_candle', 'random']);
  assert.deepEqual(strategies.expiries, ['1m', '5m', '15m']);

  const ticks = [];
  let p = 1.2;
  for (let t = 0; t < 40 * 60_000; t += 500) {
    p = +(p + (Math.sin(t / 7_000) * 0.00005)).toFixed(6);
    ticks.push({ asset: 'USDJPY', ts: T0 + 3_600_000 + t, price: p });
  }
  assert.equal((await postJson('/api/ticks', { source: 'test', ticks })).status, 200);

  const log = await (await fetch(`${base}/api/signals?asset=USDJPY&strategy=random&limit=5`)).json();
  assert.equal(log.length, 5);
  assert.ok(log.every((s) => s.asset === 'USDJPY' && s.strategy === 'random' && s.market_type === 'REAL'));

  const all = await (await fetch(`${base}/api/signals?limit=5000`)).json();
  assert.ok(all.some((s) => s.asset === 'EURUSD_otc'), 'no filter returns every asset');

  const summary = await (await fetch(`${base}/api/signals/summary`)).json();
  const row = summary.rows.find((r) => r.strategy === 'random' && r.expiry_ms === 60_000 && r.market_type === 'REAL');
  assert.equal(row.total, row.wins + row.losses + row.ties + row.voids + row.pending);
  assert.ok(!('win_rate' in row), 'no win rate without n and CI (stage 3)');
});
