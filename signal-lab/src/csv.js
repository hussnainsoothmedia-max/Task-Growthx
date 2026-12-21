// Manual CSV import: the fallback when live capture is not possible.
// Two formats, detected by header (column order is free, names are not):
//
//   ticks:   asset,timestamp,price[,market_type]
//   candles: asset,timeframe,timestamp,open,high,low,close[,market_type]
//
// timestamp: epoch ms (13 digits), epoch seconds (10 digits, decimals ok) or
// ISO-8601 WITH a timezone (e.g. 2026-12-21T10:00:00Z). A time without a zone is
// rejected: guessing the zone would silently shift every candle.
//
// Any bad row rejects the whole file, with line numbers. No partial imports.

import { TIMEFRAMES } from './config.js';
import { MARKET_TYPES } from './assets.js';

export function parseTimestamp(raw) {
  const v = raw.trim();
  if (/^\d{13}$/.test(v)) return Number(v);
  if (/^\d{10}(\.\d+)?$/.test(v)) return Math.round(Number(v) * 1000);
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i.test(v)) {
    const t = Date.parse(v.replace(' ', 'T'));
    if (Number.isFinite(t)) return t;
  }
  throw new Error(`unrecognized timestamp "${raw}" (use epoch ms, epoch seconds, or ISO-8601 with timezone)`);
}

const unquote = (s) => s.trim().replace(/^"(.*)"$/, '$1').trim();

function parsePrice(raw, name) {
  const v = unquote(raw);
  if (!/^\d+(\.\d+)?$/.test(v)) throw new Error(`${name} "${raw}" is not a positive number`);
  const n = Number(v);
  if (!(n > 0)) throw new Error(`${name} must be > 0`);
  return n;
}

export function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const headerIdx = lines.findIndex((l) => l.trim() !== '');
  if (headerIdx < 0) throw new Error('CSV is empty');
  const header = lines[headerIdx].split(',').map((h) => unquote(h).toLowerCase());
  const col = (name) => header.indexOf(name);

  const has = (...names) => names.every((n) => col(n) >= 0);
  let kind;
  if (has('asset', 'timeframe', 'timestamp', 'open', 'high', 'low', 'close')) kind = 'candles';
  else if (has('asset', 'timestamp', 'price')) kind = 'ticks';
  else {
    throw new Error(
      `unrecognized CSV header "${lines[headerIdx]}". Expected "asset,timestamp,price" (ticks) ` +
      'or "asset,timeframe,timestamp,open,high,low,close" (candles).'
    );
  }

  const rows = [];
  const errors = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '') continue;
    const cells = line.split(',');
    const get = (n) => (col(n) >= 0 ? cells[col(n)] ?? '' : '');
    try {
      if (cells.length !== header.length) throw new Error(`expected ${header.length} columns, got ${cells.length}`);
      const asset = unquote(get('asset'));
      if (!asset) throw new Error('asset is empty');
      let marketType;
      if (col('market_type') >= 0 && unquote(get('market_type')) !== '') {
        marketType = unquote(get('market_type')).toUpperCase();
        if (!MARKET_TYPES.includes(marketType)) throw new Error(`market_type must be OTC or REAL`);
      }
      const ts = parseTimestamp(unquote(get('timestamp')));

      if (kind === 'ticks') {
        rows.push({ asset, ts, price: parsePrice(get('price'), 'price'), marketType });
      } else {
        const tf = unquote(get('timeframe'));
        const tfMs = TIMEFRAMES[tf];
        if (!tfMs) throw new Error(`timeframe "${tf}" not one of ${Object.keys(TIMEFRAMES).join(', ')}`);
        if (ts % tfMs !== 0) throw new Error(`timestamp is not aligned to a ${tf} candle start`);
        const open = parsePrice(get('open'), 'open');
        const high = parsePrice(get('high'), 'high');
        const low = parsePrice(get('low'), 'low');
        const close = parsePrice(get('close'), 'close');
        if (high < Math.max(open, close) || low > Math.min(open, close) || low > high) {
          throw new Error('inconsistent OHLC (high must be >= open/close, low <= open/close)');
        }
        rows.push({ asset, tfMs, start: ts, open, high, low, close, marketType });
      }
    } catch (err) {
      errors.push(`line ${i + 1}: ${err.message}`);
      if (errors.length >= 20) break;
    }
  }

  if (errors.length) {
    const e = new Error(`CSV rejected, nothing imported:\n  ${errors.join('\n  ')}`);
    e.lineErrors = errors;
    throw e;
  }
  if (!rows.length) throw new Error('CSV has a header but no data rows');
  return { kind, rows };
}
