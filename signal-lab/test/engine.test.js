import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../src/db.js';
import { Ingestor } from '../src/ingest.js';
import { SignalEngine } from '../src/engine.js';
import { loadConfig } from '../src/config.js';

const T0 = Date.UTC(2026, 11, 21, 0, 0, 0);
const silent = { error() {}, log() {} };

function setup(env = {}) {
  const cfg = { ...loadConfig(env), dbPath: ':memory:' };
  const store = openStore(':memory:');
  const ing = new Ingestor(store, cfg, { log: silent });
  const engine = new SignalEngine(store, cfg, { log: silent });
  ing.onAssetUpdated = (a) => engine.step(a);
  return { store, ing, engine };
}

function walk(asset, fromMs, toMs, seed = 3) {
  let s = seed;
  let p = 1.1;
  const out = [];
  for (let t = fromMs; t < toMs; t += 500) {
    s = (s * 1103515245 + 12345) % 2 ** 31;
    p = +(p * (1 + (s / 2 ** 31 - 0.5) * 0.0004)).toFixed(5);
    out.push({ asset, ts: T0 + t, price: p });
  }
  return out;
}

const rows = (store, sql, ...args) => store.db.prepare(sql).all(...args).map((r) => ({ ...r }));

test('ticks -> candles -> signals -> resolved outcomes, end to end', () => {
  const { store, ing } = setup();
  ing.ingestTicks(walk('EURUSD_otc', 0, 3 * 3600_000), { source: 'test' });

  const byStatus = Object.fromEntries(rows(store, 'SELECT status, COUNT(*) n FROM signals GROUP BY status').map((r) => [r.status, r.n]));
  assert.ok(byStatus.win > 0 && byStatus.loss > 0, JSON.stringify(byStatus));
  const strategies = rows(store, 'SELECT DISTINCT strategy FROM signals').map((r) => r.strategy).sort();
  assert.ok(strategies.includes('random') && strategies.includes('prev_candle'));

  // Every resolved signal's exit price is the close of the 1m candle ending at T + expiry.
  const checked = rows(store, `
    SELECT s.exit_price, c.close FROM signals s
    JOIN candles c ON c.asset = s.asset AND c.tf_ms = 60000 AND c.start_ts = s.signal_ts + s.expiry_ms - 60000
    WHERE s.status IN ('win', 'loss', 'tie')`);
  assert.ok(checked.length > 50);
  assert.ok(checked.every((r) => r.exit_price === r.close));

  // Signals whose window is not final yet stay pending.
  const lastFinal = store.q.finalizedFor.get('EURUSD_otc', 60000).until_ts;
  const pending = rows(store, "SELECT signal_ts, expiry_ms FROM signals WHERE status = 'pending'");
  assert.ok(pending.length > 0);
  assert.ok(pending.every((r) => r.signal_ts + r.expiry_ms > lastFinal));
});

test('no signal is generated from a window containing a bad candle, and windows with gaps are voided', () => {
  const { store, ing } = setup();
  // 90 min of data, a 3-minute outage, then 60 more minutes.
  ing.ingestTicks(walk('GBPUSD_otc', 0, 90 * 60_000), { source: 'test' });
  ing.ingestTicks(walk('GBPUSD_otc', 93 * 60_000, 153 * 60_000, 9), { source: 'test' });

  const outageStart = T0 + 90 * 60_000;
  const outageEnd = T0 + 93 * 60_000;
  // Resolved signals whose window overlaps the outage must be void.
  const overlapping = rows(store, `
    SELECT status, void_reason FROM signals
    WHERE status != 'pending' AND signal_ts < ? AND signal_ts + expiry_ms > ?`, outageEnd, outageStart);
  assert.ok(overlapping.length > 0);
  assert.ok(overlapping.every((r) => r.status === 'void'), JSON.stringify(overlapping.filter((r) => r.status !== 'void')));

  // RSI/EMA need 60 clean candles: nothing from them in the hour after the outage.
  const slow = rows(store, `SELECT COUNT(*) n FROM signals WHERE strategy IN ('rsi14_meanrev','ema9_21_cross')
    AND signal_ts > ? AND signal_ts < ?`, outageStart, outageEnd + 60 * 60_000);
  assert.equal(slow[0].n, 0);
});

test('restarting the engine does not duplicate or change signals', () => {
  const { store, ing } = setup();
  ing.ingestTicks(walk('EURUSD_otc', 0, 2 * 3600_000), { source: 'test' });
  const before = rows(store, 'SELECT * FROM signals ORDER BY id');
  const fresh = new SignalEngine(store, { ...loadConfig({}), dbPath: ':memory:' }, { log: silent });
  fresh.step('EURUSD_otc');
  assert.deepEqual(rows(store, 'SELECT * FROM signals ORDER BY id'), before);
});

test('imported CSV candles are tested too', () => {
  const { store, ing } = setup();
  const rowsIn = [];
  let p = 2000;
  for (let i = 0; i < 120; i++) {
    const open = p;
    p = +(p + (i % 3 === 0 ? 1 : -0.5)).toFixed(2);
    rowsIn.push({ asset: 'XAUUSD', tfMs: 60_000, start: T0 + i * 60_000, open, high: Math.max(open, p), low: Math.min(open, p), close: p });
  }
  ing.importCandles(rowsIn);
  const n = rows(store, "SELECT COUNT(*) n FROM signals WHERE asset = 'XAUUSD' AND status != 'pending'")[0].n;
  assert.ok(n > 50, `resolved ${n}`);
});

test('rejects an expiry that is not a multiple of the signal timeframe', () => {
  const store = openStore(':memory:');
  assert.throws(() => new SignalEngine(store, { ...loadConfig({ SIGNAL_TF: '5m', EXPIRIES: '1m' }) }, { log: silent }), /multiple/);
});
