// Tick ingestion and candle finalization.
//
// Flow: validate -> reject duplicates / late / glitch / clock-jump ticks
// (each one counted) -> store -> finalize candles whose window is complete.
//
// "Final" means a candle will never change again. A candle is finalized only
// once a tick at or after its end has been recorded, so we know whether the
// feed was alive until the very end of its window.

import { TIMEFRAMES, tfLabelFromMs } from './config.js';
import { buildCandles, bucketStart } from './candles.js';
import { classifyMarket } from './assets.js';

const ASSET_RE = /^[A-Za-z0-9_#.\-()/ ]{1,40}$/;
const MIN_TS = Date.UTC(2015, 0, 1);
const DAY = 86_400_000;

export function validateTick(t, now = Date.now()) {
  if (!t || typeof t !== 'object') return 'tick is not an object';
  if (typeof t.asset !== 'string' || !ASSET_RE.test(t.asset)) return `bad asset ${JSON.stringify(t.asset)}`;
  if (!Number.isInteger(t.ts)) return 'ts must be integer epoch milliseconds';
  if (t.ts < MIN_TS || t.ts > now + DAY) return `ts ${t.ts} out of range (expected epoch milliseconds)`;
  if (typeof t.price !== 'number' || !Number.isFinite(t.price) || t.price <= 0) return `bad price ${t.price}`;
  if (t.receivedAt != null && !Number.isInteger(t.receivedAt)) return 'receivedAt must be integer epoch milliseconds';
  return null;
}

const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export class Ingestor {
  constructor(store, cfg, { log = console } = {}) {
    this.store = store;
    this.cfg = cfg;
    this.log = log;
    this.assets = new Map(); // asset -> in-memory state
    this.lastSessionId = null;
    this.capture = null; // last heartbeat from the extension
    this.onAssetUpdated = null; // called with an asset name after its candles change (signal engine)
  }

  #notify(assets) {
    if (!this.onAssetUpdated) return;
    for (const a of assets) this.onAssetUpdated(a);
  }

  #state(asset) {
    let s = this.assets.get(asset);
    if (s) return s;
    const { q } = this.store;
    const until = {};
    for (const row of q.getFinalized.all(asset)) until[row.tf_ms] = row.until_ts;
    const last = q.lastTicks.all(asset, 1)[0];
    const row = q.getAsset.get(asset);
    s = {
      firstTs: row?.first_ts ?? null,
      lastTs: last?.ts ?? null,
      lastPrice: last?.price ?? null,
      offsets: [],
      until,
    };
    this.assets.set(asset, s);
    return s;
  }

  /** Ticks older than this would change a candle that is already final, so they are rejected. */
  #lateCutoff(s) {
    const vals = Object.values(s.until);
    return vals.length ? Math.max(...vals) : -Infinity;
  }

  bump(kind, asset = '*', tf = '', n = 1) {
    if (n > 0) this.store.q.bumpQuality.run(kind, asset, tf, n);
  }

  recordError(source, kind, message, sample = null) {
    const text = sample == null ? null : String(typeof sample === 'string' ? sample : JSON.stringify(sample)).slice(0, 2000);
    this.store.q.addError.run(Date.now(), source, kind, message, text);
    this.log.error(`\n!!! [signal-lab] ${source}/${kind}: ${message}${text ? `\n    sample: ${text.slice(0, 300)}` : ''}\n`);
  }

  /**
   * @param {object[]} ticks  [{asset, ts (ms), price, receivedAt?}]
   * @param {{source:string, sessionId?:string}} meta
   */
  ingestTicks(ticks, { source, sessionId = null }) {
    if (!Array.isArray(ticks)) throw new TypeError('ticks must be an array');
    const now = Date.now();
    const summary = { received: ticks.length, accepted: 0, duplicate: 0, late: 0, invalid: 0, spike: 0, clockJump: 0 };

    if (sessionId && this.lastSessionId && sessionId !== this.lastSessionId) this.bump('reconnect');
    if (sessionId) this.lastSessionId = sessionId;

    const valid = [];
    let firstInvalid = null;
    for (const t of ticks) {
      const err = validateTick(t, now);
      if (err) {
        summary.invalid++;
        this.bump('invalid_tick', typeof t?.asset === 'string' && ASSET_RE.test(t.asset) ? t.asset : '*');
        firstInvalid ??= { err, t };
      } else valid.push(t);
    }
    if (firstInvalid) {
      this.recordError(source, 'invalid_tick', `${summary.invalid} invalid tick(s) excluded: ${firstInvalid.err}`, firstInvalid.t);
    }

    valid.sort((a, b) => a.ts - b.ts);
    const touched = new Set();
    const { q } = this.store;

    this.store.transaction(() => {
      for (const t of valid) {
        const s = this.#state(t.asset);

        if (t.ts < this.#lateCutoff(s)) {
          // A resent copy of a tick we already have is a duplicate, not late data.
          const dup = q.tickExists.get(t.asset, t.ts, t.price);
          summary[dup ? 'duplicate' : 'late']++;
          this.bump(dup ? 'duplicate_tick' : 'late_tick', t.asset);
          continue;
        }

        if (t.receivedAt != null) {
          const off = t.receivedAt - t.ts;
          const enough = s.offsets.length >= this.cfg.minClockSamples;
          const jumped = enough && Math.abs(off - median(s.offsets)) > this.cfg.maxClockJumpMs;
          // Always remember the offset: if the clock really moved, the median
          // follows after about half a window and ticks are accepted again.
          s.offsets.push(off);
          if (s.offsets.length > this.cfg.clockWindow) s.offsets.shift();
          if (jumped) {
            summary.clockJump++;
            this.bump('clock_jump', t.asset);
            continue;
          }
        }

        if (s.lastPrice != null && Math.abs(t.price / s.lastPrice - 1) > this.cfg.maxPriceJump) {
          summary.spike++;
          this.bump('price_spike', t.asset);
          continue;
        }

        const res = q.insertTick.run(t.asset, t.ts, t.price, t.receivedAt ?? null, sessionId, source);
        if (res.changes === 0) {
          summary.duplicate++;
          this.bump('duplicate_tick', t.asset);
          continue;
        }

        summary.accepted++;
        s.lastPrice = t.price;
        if (s.lastTs == null || t.ts > s.lastTs) s.lastTs = t.ts;
        if (s.firstTs == null || t.ts < s.firstTs) s.firstTs = t.ts;
        q.upsertAsset.run(t.asset, classifyMarket(t.asset), t.ts, t.ts);
        touched.add(t.asset);
      }
      for (const asset of touched) this.finalize(asset);
    });
    this.#notify(touched);

    return summary;
  }

  /** Build and store every candle whose window is now complete. */
  finalize(asset) {
    const s = this.#state(asset);
    if (s.lastTs == null || s.firstTs == null) return;
    const { q } = this.store;

    for (const tfMs of Object.values(TIMEFRAMES)) {
      const tf = tfLabelFromMs(tfMs);
      const from = s.until[tfMs] ?? bucketStart(s.firstTs, tfMs);
      const to = bucketStart(s.lastTs, tfMs); // the bucket holding the newest tick is still open
      if (to <= from) continue;

      const ticks = q.ticksInRange.all(asset, from, to);
      const prevTick = q.prevTick.get(asset, from) ?? null;
      const nextTick = q.nextTick.get(asset, to) ?? null;
      const { candles, missingBuckets } = buildCandles(ticks, {
        tfMs, from, to, prevTick, nextTick, maxGapMs: this.cfg.maxGapMs,
      });

      for (const c of candles) {
        q.upsertCandle.run(asset, tfMs, c.start, c.open, c.high, c.low, c.close, c.tickCount,
          c.maxGapMs, c.status, c.reasons.join(','), 'ticks');
        if (c.status === 'bad') this.bump('bad_candle', asset, tf);
      }
      this.bump('missing_candle', asset, tf, missingBuckets);
      q.setFinalized.run(asset, tfMs, to);
      s.until[tfMs] = to;
    }
  }

  /**
   * Store OHLC candles imported from CSV. They bypass tick checks, so only
   * self-consistent rows are accepted; candles built from ticks are never overwritten.
   */
  importCandles(rows) {
    const summary = { received: rows.length, accepted: 0, conflict: 0 };
    const { q } = this.store;
    const touched = new Set();
    this.store.transaction(() => {
      for (const r of rows) {
        const res = q.insertCandleIfAbsent.run(r.asset, r.tfMs, r.start, r.open, r.high, r.low, r.close,
          0, null, 'ok', 'csv_import', 'csv');
        if (res.changes === 0) {
          summary.conflict++;
          this.bump('csv_candle_conflict', r.asset, tfLabelFromMs(r.tfMs));
          continue;
        }
        q.upsertAsset.run(r.asset, r.marketType ?? classifyMarket(r.asset), r.start, r.start + r.tfMs);
        if (r.marketType) q.setMarketType.run(r.marketType, r.asset);
        summary.accepted++;
        touched.add(r.asset);
      }
    });
    this.#notify(touched);
    return summary;
  }

  qualityReport() {
    const { q } = this.store;
    const counters = q.listQuality.all().map((r) => ({ ...r }));
    const candles = {};
    for (const r of q.candleStatusCounts.all()) {
      const key = `${r.asset}|${tfLabelFromMs(r.tf_ms)}`;
      candles[key] ??= { asset: r.asset, tf: tfLabelFromMs(r.tf_ms), ok: 0, bad: 0 };
      candles[key][r.status] = r.n;
    }
    const totals = {};
    for (const c of counters) totals[c.kind] = (totals[c.kind] ?? 0) + c.count;
    return { totals, counters, candles: Object.values(candles) };
  }
}
