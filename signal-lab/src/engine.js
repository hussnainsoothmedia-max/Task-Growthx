// Signal engine: runs the strategies over FINAL candles as they appear, logs
// signals, and resolves them once their expiry window is final.
//
// It only ever writes to its own database. It never places trades and never
// talks to Quotex.

import { tfMsFromLabel } from './config.js';
import { STRATEGIES } from './strategies.js';
import { generateSignals, resolveSignal, busyKey } from './signals.js';

const toCandle = (r, tfMs) => ({
  start: r.start_ts, end: r.start_ts + tfMs, open: r.open, high: r.high, low: r.low, close: r.close, status: r.status,
});

export class SignalEngine {
  constructor(store, cfg, { strategies = STRATEGIES, log = console } = {}) {
    this.store = store;
    this.log = log;
    this.strategies = strategies;
    this.tfMs = tfMsFromLabel(cfg.signalTf);
    this.expiries = cfg.expiries.map((e) => {
      const ms = tfMsFromLabel(e);
      if (ms % this.tfMs !== 0) throw new Error(`expiry ${e} is not a multiple of signal timeframe ${cfg.signalTf}`);
      return ms;
    });
    this.lookback = Math.max(...strategies.map((s) => s.lookback));
  }

  /**
   * Latest time up to which candles of the signal timeframe are final for this asset.
   * Tick-built candles: the finalized mark. CSV candles: the end of the last imported one.
   */
  horizon(asset) {
    const { q } = this.store;
    const fin = q.finalizedFor.get(asset, this.tfMs)?.until_ts ?? null;
    const csv = q.csvCandleEnd.get(asset, this.tfMs)?.end_ts ?? null;
    if (fin == null && csv == null) return null;
    return Math.max(fin ?? -Infinity, csv ?? -Infinity);
  }

  /** Evaluate new decision times and resolve due signals for one asset. */
  step(asset) {
    const horizon = this.horizon(asset);
    if (horizon == null) return { generated: 0, resolved: 0 };
    return this.store.transaction(() => ({
      generated: this.#generate(asset, horizon),
      resolved: this.#resolve(asset, horizon),
    }));
  }

  #generate(asset, horizon) {
    const { q } = this.store;
    const tf = this.tfMs;
    const lastT = q.getEngineState.get(asset, tf)?.last_t ?? -Infinity;

    // Decision times T = end of every candle that closed after lastT and is final.
    const fromStart = Number.isFinite(lastT) ? lastT : 0;
    const starts = q.candleStartsInRange.all(asset, tf, fromStart, horizon - tf + 1);
    if (!starts.length) return 0;

    const busy = new Map();
    for (const s of this.strategies) {
      for (const e of this.expiries) {
        const t = q.lastSignalTs.get(s.id, asset, e)?.t;
        if (t != null) busy.set(busyKey(s.id, asset, e), t + e);
      }
    }

    let generated = 0;
    let T = lastT;
    for (const { start_ts } of starts) {
      T = start_ts + tf;
      if (T > horizon) break;
      // The query itself only returns candles with start < T, i.e. closed by T.
      const candles = q.candlesBefore.all(asset, tf, T, this.lookback).map((r) => toCandle(r, tf));
      const sigs = generateSignals({
        candles, T, asset, tfMs: tf, expiries: this.expiries, strategies: this.strategies, busy,
      });
      for (const s of sigs) {
        const r = q.insertSignal.run(s.strategy, s.asset, s.tfMs, s.expiryMs, s.T, s.direction, s.entryPrice);
        generated += Number(r.changes);
      }
    }
    if (Number.isFinite(T)) q.setEngineState.run(asset, tf, T);
    return generated;
  }

  #resolve(asset, horizon) {
    const { q } = this.store;
    const tf = this.tfMs;
    const now = Date.now();
    let resolved = 0;
    for (const row of q.pendingDue.all(asset, horizon)) {
      const window = q.candlesBetween.all(asset, tf, row.signal_ts, row.signal_ts + row.expiry_ms).map((r) => toCandle(r, tf));
      const res = resolveSignal(
        { T: row.signal_ts, expiryMs: row.expiry_ms, direction: row.direction, entryPrice: row.entry_price }, window, tf
      );
      q.resolveSignal.run(res.status, res.exitPrice, res.voidReason, now, row.id);
      resolved++;
    }
    return resolved;
  }
}
