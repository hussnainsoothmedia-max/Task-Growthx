import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSignal, generateSignals } from '../src/signals.js';
import { STRATEGIES } from '../src/strategies.js';

const TF = 60_000;
const T = Date.UTC(2026, 11, 21, 10, 0, 0);
const c = (k, close, status = 'ok') => ({ start: T + k * TF, open: close, high: close, low: close, close, status });

test('UP wins when exit > entry, loses when exit < entry', () => {
  assert.equal(resolveSignal({ T, expiryMs: TF, direction: 'UP', entryPrice: 1.0 }, [c(0, 1.1)], TF).status, 'win');
  assert.equal(resolveSignal({ T, expiryMs: TF, direction: 'UP', entryPrice: 1.0 }, [c(0, 0.9)], TF).status, 'loss');
});

test('DOWN wins when exit < entry', () => {
  const r = resolveSignal({ T, expiryMs: TF, direction: 'DOWN', entryPrice: 1.0 }, [c(0, 0.9)], TF);
  assert.deepEqual(r, { status: 'win', voidReason: null, exitPrice: 0.9 });
  assert.equal(resolveSignal({ T, expiryMs: TF, direction: 'DOWN', entryPrice: 1.0 }, [c(0, 1.2)], TF).status, 'loss');
});

test('equal exit price is a TIE (refund), never a win', () => {
  for (const direction of ['UP', 'DOWN']) {
    assert.equal(resolveSignal({ T, expiryMs: TF, direction, entryPrice: 1.0 }, [c(0, 1.0)], TF).status, 'tie');
  }
});

test('5m expiry uses the close of the 5th candle, ignoring moves in between', () => {
  const window = [c(0, 2), c(1, 0.5), c(2, 3), c(3, 0.1), c(4, 1.01)];
  const r = resolveSignal({ T, expiryMs: 5 * TF, direction: 'UP', entryPrice: 1.0 }, window, TF);
  assert.equal(r.status, 'win');
  assert.equal(r.exitPrice, 1.01);
});

test('a missing candle in the window voids the signal', () => {
  const r = resolveSignal({ T, expiryMs: 5 * TF, direction: 'UP', entryPrice: 1 }, [c(0, 2), c(1, 2), c(3, 2), c(4, 2)], TF);
  assert.deepEqual(r, { status: 'void', voidReason: 'missing_candle', exitPrice: null });
});

test('a bad candle in the window voids the signal', () => {
  const r = resolveSignal({ T, expiryMs: 5 * TF, direction: 'UP', entryPrice: 1 }, [c(0, 2), c(1, 2), c(2, 2, 'bad'), c(3, 2), c(4, 2)], TF);
  assert.equal(r.status, 'void');
  assert.equal(r.voidReason, 'bad_candle');
});

test('expiry must be a whole number of candles', () => {
  assert.throws(() => resolveSignal({ T, expiryMs: 90_000, direction: 'UP', entryPrice: 1 }, [], TF));
});

test('entry price is the close of the candle ending at T', () => {
  const candles = [c(-2, 1.0), { ...c(-1, 1.5), open: 1.2 }];
  const sigs = generateSignals({ candles, T, asset: 'X', tfMs: TF, expiries: [TF], strategies: STRATEGIES.filter((s) => s.id === 'prev_candle'), busy: new Map() });
  assert.equal(sigs.length, 1);
  assert.equal(sigs[0].direction, 'UP');
  assert.equal(sigs[0].entryPrice, 1.5);
});

test('one open signal at a time per strategy x asset x expiry', () => {
  const random = STRATEGIES.filter((s) => s.id === 'random');
  const candles = Array.from({ length: 40 }, (_, k) => c(k - 40, 1 + k / 100));
  const busy = new Map();
  const all = [];
  for (let k = -30; k <= 0; k++) {
    const Tk = T + k * TF;
    all.push(...generateSignals({ candles: candles.filter((x) => x.start + TF <= Tk), T: Tk, asset: 'X', tfMs: TF, expiries: [TF, 5 * TF], strategies: random, busy }));
  }
  const fives = all.filter((s) => s.expiryMs === 5 * TF).map((s) => s.T);
  for (let i = 1; i < fives.length; i++) assert.ok(fives[i] - fives[i - 1] >= 5 * TF, 'overlapping 5m signals');
  assert.equal(all.filter((s) => s.expiryMs === TF).length, 31, '1m signals at every minute');
  assert.equal(fives.length, 7); // minutes -30, -25, ..., 0
});
