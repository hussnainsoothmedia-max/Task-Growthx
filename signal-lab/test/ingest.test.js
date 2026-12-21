import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../src/db.js';
import { Ingestor, validateTick } from '../src/ingest.js';
import { loadConfig } from '../src/config.js';

const T0 = Date.UTC(2026, 11, 21, 10, 0, 0);
const silent = { error() {}, log() {} };

function setup(overrides = {}) {
  const cfg = { ...loadConfig({}), dbPath: ':memory:', ...overrides };
  const store = openStore(':memory:');
  return { store, ing: new Ingestor(store, cfg, { log: silent }) };
}

// 2 ticks per second from T0, flat price unless priceFn given.
function stream(asset, seconds, { startMs = 0, priceFn = () => 1.1, offset = 150 } = {}) {
  const out = [];
  for (let t = startMs; t < startMs + seconds * 1000; t += 500) {
    out.push({ asset, ts: T0 + t, price: priceFn(t), receivedAt: T0 + t + offset });
  }
  return out;
}

const candles = (store, asset, tfMs) =>
  store.db.prepare('SELECT * FROM candles WHERE asset = ? AND tf_ms = ? ORDER BY start_ts').all(asset, tfMs);
const quality = (ing, kind) => ing.qualityReport().totals[kind] ?? 0;

test('validateTick rejects bad fields', () => {
  const ok = { asset: 'EURUSD_otc', ts: T0, price: 1.1 };
  assert.equal(validateTick(ok, T0), null);
  assert.match(validateTick({ ...ok, ts: T0 / 1000 }, T0), /out of range/);
  assert.match(validateTick({ ...ok, ts: 1.5 }, T0), /integer/);
  assert.match(validateTick({ ...ok, price: 0 }, T0), /price/);
  assert.match(validateTick({ ...ok, price: NaN }, T0), /price/);
  assert.match(validateTick({ ...ok, asset: '' }, T0), /asset/);
});

test('ticks build finalized 3s and 1m candles; the open bucket is not finalized', () => {
  const { store, ing } = setup();
  const s = ing.ingestTicks(stream('EURUSD_otc', 125), { source: 'test', sessionId: 'a' });
  assert.equal(s.accepted, 250);

  const m1 = candles(store, 'EURUSD_otc', 60_000);
  assert.equal(m1.length, 2, 'two complete minutes; the third is still open');
  assert.equal(m1[0].status, 'bad', 'first candle has no prior tick');
  assert.equal(m1[1].status, 'ok');
  assert.equal(m1[1].tick_count, 120);

  const s3 = candles(store, 'EURUSD_otc', 3_000);
  assert.equal(s3.length, 41); // 0..120s; bucket at 123s is open
  assert.equal(s3.filter((c) => c.status === 'ok').length, 40);

  const asset = store.q.getAsset.get('EURUSD_otc');
  assert.equal(asset.market_type, 'OTC');
});

test('duplicates are counted and stored once, including resent batches', () => {
  const { store, ing } = setup();
  const batch = stream('EURUSD', 20);
  ing.ingestTicks(batch, { source: 'test' });
  const again = ing.ingestTicks(batch, { source: 'test' });
  assert.equal(again.accepted, 0);
  assert.equal(again.duplicate, batch.length);
  assert.equal(quality(ing, 'duplicate_tick'), batch.length);
  assert.equal(store.db.prepare('SELECT COUNT(*) n FROM ticks').get().n, batch.length);
  assert.equal(store.q.getAsset.get('EURUSD').market_type, 'REAL');
});

test('late ticks that would change a final candle are rejected and counted', () => {
  const { ing } = setup();
  ing.ingestTicks(stream('GBPUSD_otc', 70), { source: 'test' });
  const late = ing.ingestTicks([{ asset: 'GBPUSD_otc', ts: T0 + 1_250, price: 1.1, receivedAt: T0 + 70_000 }], { source: 'test' });
  assert.equal(late.late, 1);
  assert.equal(quality(ing, 'late_tick'), 1);
});

test('price spikes are excluded', () => {
  const { ing } = setup();
  const ticks = stream('BTCUSD_otc', 5);
  ticks[4] = { ...ticks[4], price: 2.0 }; // +80% in half a second
  const s = ing.ingestTicks(ticks, { source: 'test' });
  assert.equal(s.spike, 1);
  assert.equal(quality(ing, 'price_spike'), 1);
});

test('clock jumps are excluded, and capture recovers if the clock really moved', () => {
  const { ing } = setup();
  const before = stream('EURJPY_otc', 10, { offset: 200 });
  const after = stream('EURJPY_otc', 30, { startMs: 10_000, offset: 20_200 }); // local clock jumped 20s
  const s1 = ing.ingestTicks(before, { source: 'test' });
  assert.equal(s1.clockJump, 0);
  const s2 = ing.ingestTicks(after, { source: 'test' });
  assert.ok(s2.clockJump > 0 && s2.clockJump <= 26, `excluded ${s2.clockJump}`);
  assert.ok(s2.accepted > 30, 'accepted again once the new offset dominates the window');
});

test('a feed gap makes the affected candles bad and counts missing ones', () => {
  const { store, ing } = setup();
  ing.ingestTicks(stream('AUDUSD_otc', 30), { source: 'test', sessionId: 's1' });
  // reconnect after 40s of silence
  ing.ingestTicks(stream('AUDUSD_otc', 30, { startMs: 70_000 }), { source: 'test', sessionId: 's2' });
  assert.equal(quality(ing, 'reconnect'), 1);

  const s5 = candles(store, 'AUDUSD_otc', 5_000);
  const at = (sec) => s5.find((c) => c.start_ts === T0 + sec * 1000);
  assert.equal(at(25).status, 'ok', '25-30s fully observed (last tick 29.5s)');
  assert.equal(at(35), undefined, 'no ticks: no candle');
  assert.equal(at(70).status, 'ok', 'window 70-75s fully observed');

  const m1 = candles(store, 'AUDUSD_otc', 60_000);
  assert.equal(m1[0].status, 'bad');
  assert.match(m1[0].reasons, /gap/);

  const missing5s = ing.qualityReport().counters.find((c) => c.kind === 'missing_candle' && c.tf === '5s');
  assert.equal(missing5s.count, 8); // 30s..70s
});

test('candle CSV import never overwrites tick-built candles', () => {
  const { ing } = setup();
  ing.ingestTicks(stream('EURUSD_otc', 130), { source: 'test' });
  const s = ing.importCandles([
    { asset: 'EURUSD_otc', tfMs: 60_000, start: T0 + 60_000, open: 1, high: 2, low: 1, close: 2 },
    { asset: 'EURUSD_otc', tfMs: 60_000, start: T0 + 600_000, open: 1, high: 2, low: 1, close: 2 },
  ]);
  assert.equal(s.accepted, 1);
  assert.equal(s.conflict, 1);
});
