import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rsiSeries, emaSeries } from '../src/indicators.js';
import { STRATEGIES, seededCoin } from '../src/strategies.js';

const near = (a, b, eps = 0.005) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('RSI(14) matches the hand-computed classic example', () => {
  // StockCharts' RSI example closes. Exact first value: gains 3.34/14, losses 1.40/14,
  // RS = 2.3857 -> RSI 70.46. (Their published 70.53 comes from rounding intermediate averages.)
  const c = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28,
    46.00, 46.03, 46.41, 46.22, 45.64];
  const r = rsiSeries(c, 14);
  assert.equal(r[13], null);
  near(r[14], 70.464);
  near(r[15], 66.249);
  near(r[19], 57.915);
});

test('RSI edge cases: flat = 50, only rises = 100, only falls = 0', () => {
  assert.equal(rsiSeries(new Array(20).fill(1), 14).at(-1), 50);
  assert.equal(rsiSeries(Array.from({ length: 20 }, (_, i) => i + 1), 14).at(-1), 100);
  assert.equal(rsiSeries(Array.from({ length: 20 }, (_, i) => 100 - i), 14).at(-1), 0);
});

test('EMA seeds with the simple average then smooths', () => {
  const e = emaSeries([1, 2, 3, 10], 3); // seed (1+2+3)/3 = 2, then 10*0.5 + 2*0.5 = 6
  assert.deepEqual(e, [null, null, 2, 6]);
});

const strat = (id) => STRATEGIES.find((s) => s.id === id);
const candlesFrom = (closes) => closes.map((c, i) => ({ start: i * 60_000, open: i ? closes[i - 1] : c, high: c, low: c, close: c, status: 'ok' }));

test('RSI strategy: UP after a long fall, DOWN after a long rise, nothing in the middle', () => {
  const s = strat('rsi14_meanrev');
  assert.equal(s.evaluate(candlesFrom(Array.from({ length: 60 }, (_, i) => 100 - i * 0.1))), 'UP');
  assert.equal(s.evaluate(candlesFrom(Array.from({ length: 60 }, (_, i) => 100 + i * 0.1))), 'DOWN');
  assert.equal(s.evaluate(candlesFrom(Array.from({ length: 60 }, (_, i) => 100 + (i % 2) * 0.1))), null);
});

test('EMA cross strategy fires only on the crossing candle', () => {
  const s = strat('ema9_21_cross');
  const fallThenJump = [...Array.from({ length: 59 }, (_, i) => 100 - i * 0.01), 105];
  assert.equal(s.evaluate(candlesFrom(fallThenJump)), 'UP');
  const riseThenDrop = [...Array.from({ length: 59 }, (_, i) => 100 + i * 0.01), 95];
  assert.equal(s.evaluate(candlesFrom(riseThenDrop)), 'DOWN');
  const steadyRise = Array.from({ length: 60 }, (_, i) => 100 + i * 0.01);
  assert.equal(s.evaluate(candlesFrom(steadyRise)), null, 'already above: no new cross');
});

test('previous-candle strategy follows the last candle; flat candle gives nothing', () => {
  const s = strat('prev_candle');
  assert.equal(s.evaluate([{ open: 1, close: 2 }]), 'UP');
  assert.equal(s.evaluate([{ open: 2, close: 1 }]), 'DOWN');
  assert.equal(s.evaluate([{ open: 1, close: 1 }]), null);
});

test('random baseline is reproducible and close to 50/50', () => {
  assert.equal(seededCoin('EURUSD_otc|123|60000'), seededCoin('EURUSD_otc|123|60000'));
  let up = 0;
  const n = 20_000;
  for (let i = 0; i < n; i++) if (seededCoin(`EURUSD_otc|${1766311200000 + i * 60_000}|60000`) === 'UP') up++;
  // 99.9% band for a fair coin at n=20000 is about +/- 1.2 percentage points.
  assert.ok(Math.abs(up / n - 0.5) < 0.012, `UP share ${up / n}`);
});
