// Pure candle builder: ticks in, candles out. No database, no clock, no I/O,
// so it can be tested exactly.
//
// Bucket rule: a tick at time t belongs to the candle starting at
// floor(t / tf) * tf (UTC epoch alignment). A tick exactly on a boundary
// opens the NEW candle. Each candle covers [start, end).
//
// Quality rule: a candle is "ok" only if we can show the feed was watched for
// its whole window. We look at every stretch between consecutive ticks
// (including the last tick before the candle and the first tick after it) and
// measure how much of that stretch falls inside the candle. If any unobserved
// stretch is longer than maxGapMs, the candle is "bad". A candle with no tick
// before it (start of capture) or after it is also "bad", because its window
// was not fully observed. Buckets with no ticks at all produce no candle and are
// counted as missing. Bad and missing candles must never be used by signals.

export function bucketStart(ts, tfMs) {
  return Math.floor(ts / tfMs) * tfMs;
}

/** Longest unobserved stretch inside [start, end) given sorted tick times. */
export function longestUnobserved(times, start, end) {
  let worst = 0;
  for (let k = 0; k < times.length - 1; k++) {
    const a = Math.max(times[k], start);
    const b = Math.min(times[k + 1], end);
    if (b > a && b - a > worst) worst = b - a;
  }
  return worst;
}

/**
 * Build candles for buckets whose start lies in [from, to).
 *
 * @param {{ts:number, price:number}[]} ticks ticks for ONE asset (any order)
 * @param {object} o
 * @param {number} o.tfMs     timeframe in ms
 * @param {number} o.from     first bucket start (aligned to tfMs)
 * @param {number} o.to       end of range, exclusive (aligned to tfMs)
 * @param {number} o.maxGapMs longest allowed unobserved stretch inside a candle
 * @param {{ts:number}|null} [o.prevTick] last tick before `from`, if known
 * @param {{ts:number}|null} [o.nextTick] first tick at or after `to`, if known
 * @returns {{candles: object[], missingBuckets: number}}
 */
export function buildCandles(ticks, { tfMs, from, to, maxGapMs, prevTick = null, nextTick = null }) {
  if (!(tfMs > 0)) throw new Error('tfMs must be > 0');
  if (from % tfMs !== 0 || to % tfMs !== 0) throw new Error('from/to must be aligned to tfMs');
  if (!(maxGapMs > 0)) throw new Error('maxGapMs must be > 0');

  // Stable sort keeps arrival order for ticks sharing a timestamp.
  const sorted = ticks.filter((t) => t.ts >= from && t.ts < to).sort((a, b) => a.ts - b.ts);

  const candles = [];
  let i = 0;
  while (i < sorted.length) {
    const start = bucketStart(sorted[i].ts, tfMs);
    const end = start + tfMs;
    let j = i;
    while (j < sorted.length && sorted[j].ts < end) j++;

    const inBucket = sorted.slice(i, j);
    const prev = i > 0 ? sorted[i - 1] : prevTick;
    const next = j < sorted.length ? sorted[j] : nextTick;

    const reasons = [];
    if (!prev) reasons.push('no_prior_tick');
    if (!next) reasons.push('no_next_tick');

    const times = [];
    times.push(prev ? prev.ts : start); // without a prior tick, assume nothing seen since start
    for (const t of inBucket) times.push(t.ts);
    times.push(next ? next.ts : end);
    const gap = longestUnobserved(times, start, end);
    if (gap > maxGapMs) reasons.push('gap');

    let high = -Infinity;
    let low = Infinity;
    for (const t of inBucket) {
      if (t.price > high) high = t.price;
      if (t.price < low) low = t.price;
    }

    candles.push({
      start,
      end,
      open: inBucket[0].price,
      high,
      low,
      close: inBucket[inBucket.length - 1].price,
      tickCount: inBucket.length,
      maxGapMs: gap,
      status: reasons.length ? 'bad' : 'ok',
      reasons,
    });
    i = j;
  }

  const totalBuckets = (to - from) / tfMs;
  return { candles, missingBuckets: totalBuckets - candles.length };
}

/** The still-forming candle, for live display only. Never stored, never used by signals. */
export function buildLiveCandle(ticks, tfMs, nowTs) {
  const start = bucketStart(nowTs, tfMs);
  const inBucket = ticks.filter((t) => t.ts >= start && t.ts < start + tfMs).sort((a, b) => a.ts - b.ts);
  if (!inBucket.length) return null;
  return {
    start,
    end: start + tfMs,
    open: inBucket[0].price,
    high: Math.max(...inBucket.map((t) => t.price)),
    low: Math.min(...inBucket.map((t) => t.price)),
    close: inBucket[inBucket.length - 1].price,
    tickCount: inBucket.length,
    status: 'live',
  };
}
