import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCandles, bucketStart, longestUnobserved, buildLiveCandle } from '../src/candles.js';

const T0 = Date.UTC(2026, 11, 21, 10, 0, 0); // aligned to 3s/5s/1m/5m/15m (13s handled separately)
const tick = (msFromT0, price) => ({ ts: T0 + msFromT0, price });

// Dense ticks every 500ms with known prices.
function dense(fromMs, toMs, priceFn) {
  const out = [];
  for (let t = fromMs; t < toMs; t += 500) out.push(tick(t, priceFn(t)));
  return out;
}

test('bucketStart aligns to epoch, boundary tick opens the new candle', () => {
  assert.equal(bucketStart(T0, 60_000), T0);
  assert.equal(bucketStart(T0 + 59_999, 60_000), T0);
  assert.equal(bucketStart(T0 + 60_000, 60_000), T0 + 60_000);
  assert.equal(bucketStart(26_000, 13_000), 26_000);
  assert.equal(bucketStart(25_999, 13_000), 13_000);
});

test('OHLC and tick count are exact for a 1m candle', () => {
  const ticks = [tick(0, 1.1), tick(10_000, 1.3), tick(20_000, 1.0), tick(59_999, 1.2)];
  const { candles } = buildCandles(ticks, {
    tfMs: 60_000, from: T0, to: T0 + 60_000, maxGapMs: 40_000,
    prevTick: tick(-100, 1.09), nextTick: tick(60_100, 1.25),
  });
  assert.equal(candles.length, 1);
  const c = candles[0];
  assert.deepEqual(
    { open: c.open, high: c.high, low: c.low, close: c.close, n: c.tickCount, status: c.status },
    { open: 1.1, high: 1.3, low: 1.0, close: 1.2, n: 4, status: 'ok' }
  );
  assert.equal(c.start, T0);
  assert.equal(c.end, T0 + 60_000);
});

test('unsorted input gives the same candles as sorted input', () => {
  const ticks = dense(0, 30_000, (t) => 1 + t / 1e6);
  const shuffled = [...ticks].reverse();
  const opts = { tfMs: 5_000, from: T0, to: T0 + 30_000, maxGapMs: 4_000, prevTick: tick(-200, 1), nextTick: tick(30_000, 1.03) };
  assert.deepEqual(buildCandles(shuffled, opts), buildCandles(ticks, opts));
});

test('ticks outside [from, to) are ignored', () => {
  const ticks = [tick(-1, 9), tick(0, 1), tick(2_999, 2), tick(3_000, 99)];
  const { candles } = buildCandles(ticks, { tfMs: 3_000, from: T0, to: T0 + 3_000, maxGapMs: 4_000, prevTick: tick(-1, 9), nextTick: tick(3_000, 99) });
  assert.equal(candles.length, 1);
  assert.equal(candles[0].high, 2);
  assert.equal(candles[0].low, 1);
});

test('13s candles split correctly', () => {
  const from = bucketStart(T0, 13_000);
  const ticks = dense(from - T0, from - T0 + 39_000, () => 1.5);
  const { candles, missingBuckets } = buildCandles(ticks, {
    tfMs: 13_000, from, to: from + 39_000, maxGapMs: 4_000,
    prevTick: { ts: from - 300, price: 1.5 }, nextTick: { ts: from + 39_000, price: 1.5 },
  });
  assert.equal(candles.length, 3);
  assert.equal(missingBuckets, 0);
  assert.deepEqual(candles.map((c) => c.start - from), [0, 13_000, 26_000]);
  assert.ok(candles.every((c) => c.tickCount === 26 && c.status === 'ok'));
});

test('a gap inside a candle marks it bad', () => {
  // 500ms ticks, then nothing from 5.5s to 9s, then 500ms ticks again. 5s candles.
  const ticks = [...dense(0, 6_000, () => 1), ...dense(9_000, 15_000, () => 1)];
  const { candles, missingBuckets } = buildCandles(ticks, {
    tfMs: 5_000, from: T0, to: T0 + 15_000, maxGapMs: 2_000,
    prevTick: tick(-100, 1), nextTick: tick(15_000, 1),
  });
  const byStart = Object.fromEntries(candles.map((c) => [(c.start - T0) / 1000, c]));
  assert.equal(byStart[0].status, 'ok');
  assert.equal(byStart[5].status, 'bad');
  assert.deepEqual(byStart[5].reasons, ['gap']);
  assert.equal(byStart[5].maxGapMs, 3_500);
  assert.equal(byStart[10].status, 'ok');
  assert.equal(missingBuckets, 0);
});

test('empty buckets produce no candle and are counted missing; neighbours judged on their own window', () => {
  // Ticks 0-9.5s, nothing until 25s. The 5s candle ends 0.5s after its last tick: still ok.
  const ticks = [...dense(0, 10_000, () => 1), ...dense(25_000, 30_000, () => 1)];
  const { candles, missingBuckets } = buildCandles(ticks, {
    tfMs: 5_000, from: T0, to: T0 + 30_000, maxGapMs: 2_000,
    prevTick: tick(-100, 1), nextTick: tick(30_000, 1),
  });
  assert.deepEqual(candles.map((c) => (c.start - T0) / 1000), [0, 5, 25]);
  assert.ok(candles.every((c) => c.status === 'ok'));
  assert.equal(missingBuckets, 3); // 10s, 15s, 20s
});

test('first candle without a prior tick and last without a next tick are bad', () => {
  const ticks = dense(0, 6_000, () => 1);
  const { candles } = buildCandles(ticks, { tfMs: 3_000, from: T0, to: T0 + 6_000, maxGapMs: 4_000 });
  assert.equal(candles[0].status, 'bad');
  assert.ok(candles[0].reasons.includes('no_prior_tick'));
  assert.equal(candles[1].status, 'bad');
  assert.ok(candles[1].reasons.includes('no_next_tick'));
});

test('longestUnobserved clips stretches to the candle window', () => {
  // prev tick 100s before the window, first tick 1s into it: only 1s unobserved inside.
  assert.equal(longestUnobserved([-100_000, 1_000, 2_000, 5_500], 0, 5_000), 3_000);
  assert.equal(longestUnobserved([0, 5_000], 0, 5_000), 5_000);
});

test('rejects unaligned ranges', () => {
  assert.throws(() => buildCandles([], { tfMs: 60_000, from: T0 + 1, to: T0 + 60_000, maxGapMs: 1 }));
});

test('live candle reflects the forming bucket only', () => {
  const ticks = [tick(59_000, 1), tick(60_500, 2), tick(61_000, 3)];
  const live = buildLiveCandle(ticks, 60_000, T0 + 61_000);
  assert.equal(live.start, T0 + 60_000);
  assert.equal(live.open, 2);
  assert.equal(live.close, 3);
  assert.equal(live.status, 'live');
});
