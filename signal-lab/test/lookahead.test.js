// LOOK-AHEAD LEAK TESTS
// Proves that a signal at time T depends only on candles that closed at or before T.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSignals, historyAt } from '../src/signals.js';
import { STRATEGIES } from '../src/strategies.js';
import { openStore } from '../src/db.js';
import { Ingestor } from '../src/ingest.js';
import { SignalEngine } from '../src/engine.js';
import { loadConfig } from '../src/config.js';

const TF = 60_000;
const T0 = Date.UTC(2026, 11, 21, 0, 0, 0);
const EXPIRIES = [60_000, 300_000, 900_000];

// Random-walk candles with a fixed seed, so failures are reproducible.
function makeCandles(n, seed = 42) {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const out = [];
  let price = 1.1;
  for (let i = 0; i < n; i++) {
    const open = price;
    price = +(price * (1 + (rnd() - 0.5) * 0.004)).toFixed(5);
    out.push({ start: T0 + i * TF, end: T0 + (i + 1) * TF, open, high: Math.max(open, price), low: Math.min(open, price),
      close: price, status: rnd() < 0.03 ? 'bad' : 'ok' });
  }
  return out;
}

function runAll(candles, Ts) {
  const busy = new Map();
  return Ts.flatMap((T) => generateSignals({ candles, T, asset: 'EURUSD_otc', tfMs: TF, expiries: EXPIRIES, strategies: STRATEGIES, busy }));
}

test('future candles are never read: poisoned prices throw if touched', () => {
  const candles = makeCandles(400);
  for (let k = 100; k < 300; k++) {
    const T = T0 + k * TF;
    const poisoned = candles.map((c) => {
      if (c.end <= T) return c;
      const trap = { start: c.start };
      for (const f of ['end', 'open', 'high', 'low', 'close', 'status']) {
        Object.defineProperty(trap, f, { get() { throw new Error(`LOOK-AHEAD: read ${f} of candle ending ${c.end} at T=${T}`); } });
      }
      return trap;
    });
    // Must not throw, for every strategy and expiry.
    generateSignals({ candles: poisoned, T, asset: 'EURUSD_otc', tfMs: TF, expiries: EXPIRIES, strategies: STRATEGIES, busy: new Map() });
  }
});

test('signals with the full dataset equal signals computed with the future cut off', () => {
  const candles = makeCandles(600);
  const Ts = Array.from({ length: 500 }, (_, i) => T0 + (i + 61) * TF);
  const full = runAll(candles, Ts);
  // Re-run each T with ONLY the candles closed by T.
  const busy = new Map();
  const truncated = Ts.flatMap((T) => generateSignals({
    candles: candles.filter((c) => c.end <= T), T, asset: 'EURUSD_otc', tfMs: TF, expiries: EXPIRIES, strategies: STRATEGIES, busy,
  }));
  assert.ok(full.length > 100, `only ${full.length} signals: test would be weak`);
  assert.deepEqual(full, truncated);
});

test('rewriting the future does not change any past signal', () => {
  const a = makeCandles(600, 42);
  const b = makeCandles(600, 7); // completely different prices...
  const cut = 300;
  const mixed = [...a.slice(0, cut), ...b.slice(cut).map((c, i) => ({ ...c, start: a[cut + i].start, end: a[cut + i].end }))];
  // Last T is exactly the cut: the candle right after it is already "future".
  const Ts = Array.from({ length: cut - 60 }, (_, i) => T0 + (i + 61) * TF);
  assert.equal(Ts.at(-1), a[cut].start);
  assert.deepEqual(runAll(a, Ts), runAll(mixed, Ts));
});

test('historyAt never returns a candle that ends after T, and requires the candle closing at T', () => {
  const candles = makeCandles(200).map((c) => ({ ...c, status: 'ok' }));
  for (let k = 1; k < 200; k++) {
    const T = T0 + k * TF;
    const h = historyAt(candles, T, Math.min(k, 60), TF);
    assert.ok(h, `history at k=${k}`);
    assert.ok(h.every((c) => c.end <= T));
    assert.equal(h.at(-1).end, T);
  }
  assert.equal(historyAt(candles, T0 + 5 * TF + 1, 1, TF), null, 'T between boundaries');
  const withHole = candles.filter((_, i) => i !== 49);
  assert.equal(historyAt(withHole, T0 + 50 * TF, 1, TF), null, 'candle closing at T is missing');
  assert.equal(historyAt(withHole, T0 + 60 * TF, 20, TF), null, 'gap inside the lookback');
});

test('engine over the database: recording more data later never changes earlier signals', () => {
  const cfg = { ...loadConfig({}), dbPath: ':memory:' };
  const silent = { error() {}, log() {} };
  const ticks = [];
  let s = 1;
  let p = 1.1;
  for (let t = 0; t < 4 * 3600_000; t += 500) {
    s = (s * 1103515245 + 12345) % 2 ** 31;
    p = +(p * (1 + (s / 2 ** 31 - 0.5) * 0.0004)).toFixed(5);
    ticks.push({ asset: 'EURUSD_otc', ts: T0 + t, price: p });
  }
  const half = ticks.length / 2;

  const run = (data) => {
    const store = openStore(':memory:');
    const ing = new Ingestor(store, cfg, { log: silent });
    const engine = new SignalEngine(store, cfg, { log: silent });
    ing.onAssetUpdated = (a) => engine.step(a);
    for (let i = 0; i < data.length; i += 5000) ing.ingestTicks(data.slice(i, i + 5000), { source: 'test' });
    return store.db.prepare('SELECT strategy, expiry_ms, signal_ts, direction, entry_price FROM signals ORDER BY strategy, expiry_ms, signal_ts').all()
      .map((r) => ({ ...r }));
  };

  const early = run(ticks.slice(0, half));
  const later = run(ticks);
  const cutoff = Math.max(...early.map((r) => r.signal_ts));
  assert.ok(early.length > 50);
  assert.deepEqual(later.filter((r) => r.signal_ts <= cutoff), early);
});
