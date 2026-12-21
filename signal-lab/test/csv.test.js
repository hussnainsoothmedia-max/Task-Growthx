import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, parseTimestamp } from '../src/csv.js';

test('timestamps: epoch ms, epoch seconds, ISO with zone', () => {
  assert.equal(parseTimestamp('1766311200123'), 1766311200123);
  assert.equal(parseTimestamp('1766311200.5'), 1766311200500);
  assert.equal(parseTimestamp('2026-12-21T10:00:00Z'), Date.UTC(2026, 11, 21, 10));
  assert.equal(parseTimestamp('2026-12-21 15:00:00+05:00'), Date.UTC(2026, 11, 21, 10));
});

test('ISO time without a timezone is rejected', () => {
  assert.throws(() => parseTimestamp('2026-12-21T10:00:00'), /timezone/);
});

test('tick CSV parses', () => {
  const { kind, rows } = parseCsv('asset,timestamp,price\nEURUSD_otc,1766311200000,1.1\nEURUSD_otc,1766311200500,1.2\n');
  assert.equal(kind, 'ticks');
  assert.deepEqual(rows[1], { asset: 'EURUSD_otc', ts: 1766311200500, price: 1.2, marketType: undefined });
});

test('candle CSV parses, with market_type override', () => {
  const { kind, rows } = parseCsv(
    'asset,timeframe,timestamp,open,high,low,close,market_type\nGOLD,1m,2026-12-21T10:00:00Z,1,2,0.5,1.5,real'
  );
  assert.equal(kind, 'candles');
  assert.equal(rows[0].tfMs, 60_000);
  assert.equal(rows[0].marketType, 'REAL');
});

test('any bad row rejects the whole file with line numbers', () => {
  const csv = 'asset,timeframe,timestamp,open,high,low,close\n' +
    'X,1m,2026-12-21T10:00:00Z,1,2,0.5,1.5\n' +
    'X,1m,2026-12-21T10:00:30Z,1,2,0.5,1.5\n' + // not aligned
    'X,1m,2026-12-21T10:02:00Z,1,0.9,0.5,1.5\n' + // high < open
    'X,7m,2026-12-21T10:03:00Z,1,2,0.5,1.5\n';
  assert.throws(() => parseCsv(csv), (err) => {
    assert.match(err.message, /nothing imported/);
    assert.match(err.message, /line 3: .*aligned/);
    assert.match(err.message, /line 4: .*OHLC/);
    assert.match(err.message, /line 5: .*timeframe/);
    return true;
  });
});

test('unknown header fails loudly', () => {
  assert.throws(() => parseCsv('symbol,time,value\nX,1,2'), /unrecognized CSV header/);
});
