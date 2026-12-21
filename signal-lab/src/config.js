// Central settings. Every number here changes what counts as "good data",
// so keep them visible and documented instead of scattered through the code.

/** Candle timeframes built from ticks, in milliseconds. */
export const TIMEFRAMES = Object.freeze({
  '3s': 3_000,
  '5s': 5_000,
  '13s': 13_000,
  '1m': 60_000,
  '5m': 300_000,
  '15m': 900_000,
});

export function tfMsFromLabel(label) {
  const ms = TIMEFRAMES[label];
  if (!ms) throw new Error(`unknown timeframe "${label}" (use one of ${Object.keys(TIMEFRAMES).join(', ')})`);
  return ms;
}

export function tfLabelFromMs(ms) {
  const hit = Object.entries(TIMEFRAMES).find(([, v]) => v === ms);
  if (!hit) throw new Error(`unknown timeframe ${ms} ms`);
  return hit[0];
}

const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export function loadConfig(env = process.env) {
  return {
    host: env.HOST || '127.0.0.1', // local only, never exposed to the network
    port: num(env.PORT, 3000),
    dbPath: env.DB_PATH || 'data/signal-lab.db',

    // A candle is marked BAD if any stretch inside it longer than this had no tick.
    maxGapMs: num(env.MAX_GAP_MS, 4_000),

    // A tick that moves price more than this fraction from the previous accepted
    // tick is treated as a glitch and excluded (0.05 = 5%).
    maxPriceJump: num(env.MAX_PRICE_JUMP, 0.05),

    // Clock drift: (local receive time - feed timestamp) is tracked per asset.
    // A tick whose offset differs from the recent median by more than this is excluded.
    maxClockJumpMs: num(env.MAX_CLOCK_JUMP_MS, 3_000),
    clockWindow: 50,
    minClockSamples: 5,

    maxBodyBytes: 50 * 1024 * 1024,

    // Signals are evaluated at every close of a candle of this timeframe...
    signalTf: env.SIGNAL_TF || '1m',
    // ...and each signal is tested at each of these expiries (multiples of signalTf).
    expiries: (env.EXPIRIES || '1m,5m,15m').split(',').map((s) => s.trim()),
  };
}
