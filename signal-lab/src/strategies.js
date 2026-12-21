// The signals under test. Each strategy sees ONLY `history`: the last `lookback`
// candles that closed at or before time T, all "ok" and back-to-back with no gaps.
// It returns 'UP', 'DOWN' or null (no signal). It never sees future candles:
// see signals.js and test/lookahead.test.js.
//
// Thresholds are the textbook defaults, chosen BEFORE looking at any data.
// Tuning them on the same data you test on is how overfitting happens. If you
// change one, give the strategy a new id so old and new results never mix.

import { emaSeries, rsiSeries } from './indicators.js';

/** Deterministic coin flip: the same (asset, T, expiry) always gives the same answer. */
export function seededCoin(key) {
  // FNV-1a hash, then one round of mulberry32 to spread the bits.
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  let t = (h + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const u = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return u < 0.5 ? 'UP' : 'DOWN';
}

const closes = (history) => history.map((c) => c.close);

export const STRATEGIES = Object.freeze([
  {
    id: 'rsi14_meanrev',
    label: 'RSI(14) mean reversion: UP below 30, DOWN above 70',
    lookback: 60,
    evaluate(history) {
      const r = rsiSeries(closes(history), 14).at(-1);
      if (r == null) return null;
      if (r < 30) return 'UP';
      if (r > 70) return 'DOWN';
      return null;
    },
  },
  {
    id: 'ema9_21_cross',
    label: 'EMA(9/21) cross, trend-follow: UP when 9 crosses above 21, DOWN when below',
    lookback: 60,
    evaluate(history) {
      const c = closes(history);
      const fast = emaSeries(c, 9);
      const slow = emaSeries(c, 21);
      const n = c.length;
      if (slow[n - 2] == null) return null;
      if (fast[n - 2] <= slow[n - 2] && fast[n - 1] > slow[n - 1]) return 'UP';
      if (fast[n - 2] >= slow[n - 2] && fast[n - 1] < slow[n - 1]) return 'DOWN';
      return null;
    },
  },
  {
    id: 'prev_candle',
    label: 'Previous candle direction: next candle goes the same way',
    lookback: 1,
    evaluate(history) {
      const c = history.at(-1);
      if (c.close > c.open) return 'UP';
      if (c.close < c.open) return 'DOWN';
      return null; // flat candle: no signal
    },
  },
  {
    id: 'random',
    label: 'RANDOM baseline (coin flip). Control group: real signals must beat this',
    lookback: 1,
    baseline: true,
    evaluate(_history, ctx) {
      return seededCoin(`${ctx.asset}|${ctx.T}|${ctx.expiryMs}`);
    },
  },
]);
