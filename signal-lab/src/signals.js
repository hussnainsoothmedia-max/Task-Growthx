// Pure signal generation and resolution. No database, no clock.
//
// LOOK-AHEAD PROTECTION
// A signal at time T may only use candles that CLOSED at or before T
// (candle.end <= T). historyAt() is the single gate between the candle data and
// the strategies: it reads only `start` of later candles to skip them, and hands
// each strategy a COPY of past candles only. test/lookahead.test.js proves that
// poisoned future candles are never read and that changing the future never
// changes a past signal.
//
// ENTRY / EXIT
// Entry price = close of the candle ending at T (the last price known at T).
// Exit price  = close of the candle ending at T + expiry.
// UP wins if exit > entry, DOWN wins if exit < entry, equal = TIE (refund, not a win).
// This is idealized: a real click would land slightly after T.
//
// ONE OPEN SIGNAL AT A TIME
// Per strategy x asset x expiry, a new signal is only taken once the previous
// one has expired. Without this, a 15m expiry checked every minute would count
// 15 overlapping, almost identical bets, and the confidence interval would look
// far tighter than the evidence really is.

const DIRECTIONS = new Set(['UP', 'DOWN']);

/**
 * The last `lookback` candles ending exactly at T, all ok and contiguous, or null.
 * @param {object[]} candles sorted by start (may include candles after T: they are skipped)
 */
export function historyAt(candles, T, lookback, tfMs) {
  const past = [];
  for (const c of candles) {
    if (c.start + tfMs <= T) past.push(c); // only `start` is read on candles after T
  }
  if (past.length < lookback) return null;
  const run = past.slice(-lookback);
  if (run[run.length - 1].start + tfMs !== T) return null; // the candle closing at T must exist
  for (let k = 0; k < run.length; k++) {
    if (run[k].status !== 'ok') return null;
    if (k > 0 && run[k].start !== run[k - 1].start + tfMs) return null; // gap in the run
  }
  return run.map((c) => Object.freeze({ ...c }));
}

export const busyKey = (strategyId, asset, expiryMs) => `${strategyId}|${asset}|${expiryMs}`;

/**
 * Evaluate every strategy at time T.
 * @param {object} o
 * @param {object[]} o.candles   candles of the signal timeframe, sorted by start
 * @param {number}   o.T         decision time (a candle boundary)
 * @param {string}   o.asset
 * @param {number}   o.tfMs      signal timeframe
 * @param {number[]} o.expiries  expiry lengths in ms (multiples of tfMs)
 * @param {object[]} o.strategies
 * @param {Map<string, number>} o.busy  key -> time the previous signal expires (updated in place)
 */
export function generateSignals({ candles, T, asset, tfMs, expiries, strategies, busy }) {
  if (T % tfMs !== 0) throw new Error(`T ${T} is not on a ${tfMs} ms boundary`);
  const out = [];
  for (const s of strategies) {
    const history = historyAt(candles, T, s.lookback, tfMs);
    if (!history) continue;
    for (const expiryMs of expiries) {
      const key = busyKey(s.id, asset, expiryMs);
      if ((busy.get(key) ?? -Infinity) > T) continue; // previous signal still running
      const direction = s.evaluate(history, { asset, T, expiryMs });
      if (direction == null) continue;
      if (!DIRECTIONS.has(direction)) throw new Error(`strategy ${s.id} returned ${direction}`);
      out.push({ strategy: s.id, asset, tfMs, expiryMs, T, direction, entryPrice: history[history.length - 1].close });
      busy.set(key, T + expiryMs);
    }
  }
  return out;
}

/**
 * Decide win / loss / tie / void for one signal.
 * @param {{T:number, expiryMs:number, direction:string, entryPrice:number}} sig
 * @param {object[]} windowCandles candles with start in [T, T + expiry)
 */
export function resolveSignal(sig, windowCandles, tfMs) {
  const n = sig.expiryMs / tfMs;
  if (!Number.isInteger(n) || n < 1) throw new Error(`expiry ${sig.expiryMs} is not a multiple of ${tfMs}`);
  const byStart = new Map(windowCandles.map((c) => [c.start, c]));
  for (let k = 0; k < n; k++) {
    const c = byStart.get(sig.T + k * tfMs);
    if (!c) return { status: 'void', voidReason: 'missing_candle', exitPrice: null };
    if (c.status !== 'ok') return { status: 'void', voidReason: 'bad_candle', exitPrice: null };
  }
  const exitPrice = byStart.get(sig.T + (n - 1) * tfMs).close;
  if (exitPrice === sig.entryPrice) return { status: 'tie', voidReason: null, exitPrice };
  const up = exitPrice > sig.entryPrice;
  const win = (sig.direction === 'UP') === up;
  return { status: win ? 'win' : 'loss', voidReason: null, exitPrice };
}
