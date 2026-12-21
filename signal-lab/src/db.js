// SQLite storage using Node's built-in node:sqlite (Node >= 22.13), so there is
// no native module to compile. All timestamps are integer UTC milliseconds.

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS ticks (
  id          INTEGER PRIMARY KEY,
  asset       TEXT    NOT NULL,
  ts          INTEGER NOT NULL,
  price       REAL    NOT NULL,
  received_at INTEGER,
  session_id  TEXT,
  source      TEXT    NOT NULL,
  UNIQUE (asset, ts, price)
);
CREATE INDEX IF NOT EXISTS ticks_asset_ts ON ticks (asset, ts);

CREATE TABLE IF NOT EXISTS assets (
  asset       TEXT PRIMARY KEY,
  market_type TEXT NOT NULL CHECK (market_type IN ('OTC', 'REAL')),
  first_ts    INTEGER,
  last_ts     INTEGER
);

CREATE TABLE IF NOT EXISTS candles (
  asset      TEXT    NOT NULL,
  tf_ms      INTEGER NOT NULL,
  start_ts   INTEGER NOT NULL,
  open       REAL    NOT NULL,
  high       REAL    NOT NULL,
  low        REAL    NOT NULL,
  close      REAL    NOT NULL,
  tick_count INTEGER NOT NULL,
  max_gap_ms INTEGER,
  status     TEXT    NOT NULL CHECK (status IN ('ok', 'bad')),
  reasons    TEXT    NOT NULL DEFAULT '',
  source     TEXT    NOT NULL,
  PRIMARY KEY (asset, tf_ms, start_ts)
);

-- How far candles are final, per asset and timeframe. Final candles never change.
CREATE TABLE IF NOT EXISTS finalized (
  asset    TEXT    NOT NULL,
  tf_ms    INTEGER NOT NULL,
  until_ts INTEGER NOT NULL,
  PRIMARY KEY (asset, tf_ms)
);

-- Data-quality counters: duplicates, late ticks, glitches, gaps, bad candles...
CREATE TABLE IF NOT EXISTS quality (
  kind  TEXT    NOT NULL,
  asset TEXT    NOT NULL,
  tf    TEXT    NOT NULL DEFAULT '',
  count INTEGER NOT NULL,
  PRIMARY KEY (kind, asset, tf)
);

-- Signals logged by the engine. Never traded. Resolved from recorded candles.
CREATE TABLE IF NOT EXISTS signals (
  id          INTEGER PRIMARY KEY,
  strategy    TEXT    NOT NULL,
  asset       TEXT    NOT NULL,
  tf_ms       INTEGER NOT NULL,
  expiry_ms   INTEGER NOT NULL,
  signal_ts   INTEGER NOT NULL,
  direction   TEXT    NOT NULL CHECK (direction IN ('UP', 'DOWN')),
  entry_price REAL    NOT NULL,
  status      TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'win', 'loss', 'tie', 'void')),
  exit_price  REAL,
  void_reason TEXT,
  resolved_at INTEGER,
  UNIQUE (strategy, asset, expiry_ms, signal_ts)
);
CREATE INDEX IF NOT EXISTS signals_pending ON signals (asset, status);

-- Up to which decision time T the engine has evaluated each asset.
CREATE TABLE IF NOT EXISTS engine_state (
  asset  TEXT    NOT NULL,
  tf_ms  INTEGER NOT NULL,
  last_t INTEGER NOT NULL,
  PRIMARY KEY (asset, tf_ms)
);

-- Loud errors (format changes, rejected payloads), with a sample for debugging.
CREATE TABLE IF NOT EXISTS errors (
  id      INTEGER PRIMARY KEY,
  ts      INTEGER NOT NULL,
  source  TEXT    NOT NULL,
  kind    TEXT    NOT NULL,
  message TEXT    NOT NULL,
  sample  TEXT
);
`;

export function openStore(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
  db.exec(SCHEMA);

  const q = {
    insertTick: db.prepare(
      'INSERT OR IGNORE INTO ticks (asset, ts, price, received_at, session_id, source) VALUES (?, ?, ?, ?, ?, ?)'
    ),
    upsertAsset: db.prepare(`
      INSERT INTO assets (asset, market_type, first_ts, last_ts) VALUES (?, ?, ?, ?)
      ON CONFLICT (asset) DO UPDATE SET
        first_ts = MIN(COALESCE(first_ts, excluded.first_ts), excluded.first_ts),
        last_ts  = MAX(COALESCE(last_ts, excluded.last_ts), excluded.last_ts)`),
    setMarketType: db.prepare('UPDATE assets SET market_type = ? WHERE asset = ?'),
    getAsset: db.prepare('SELECT * FROM assets WHERE asset = ?'),
    listAssets: db.prepare(`
      SELECT a.*, (SELECT COUNT(*) FROM ticks t WHERE t.asset = a.asset) AS tick_count
      FROM assets a ORDER BY a.asset`),
    tickExists: db.prepare('SELECT 1 AS x FROM ticks WHERE asset = ? AND ts = ? AND price = ?'),
    prevTick: db.prepare('SELECT ts, price FROM ticks WHERE asset = ? AND ts < ? ORDER BY ts DESC, id DESC LIMIT 1'),
    nextTick: db.prepare('SELECT ts, price FROM ticks WHERE asset = ? AND ts >= ? ORDER BY ts ASC, id ASC LIMIT 1'),
    ticksInRange: db.prepare('SELECT ts, price FROM ticks WHERE asset = ? AND ts >= ? AND ts < ? ORDER BY ts, id'),
    lastTicks: db.prepare('SELECT ts, price FROM ticks WHERE asset = ? ORDER BY ts DESC, id DESC LIMIT ?'),
    upsertCandle: db.prepare(`
      INSERT INTO candles (asset, tf_ms, start_ts, open, high, low, close, tick_count, max_gap_ms, status, reasons, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (asset, tf_ms, start_ts) DO UPDATE SET
        open = excluded.open, high = excluded.high, low = excluded.low, close = excluded.close,
        tick_count = excluded.tick_count, max_gap_ms = excluded.max_gap_ms,
        status = excluded.status, reasons = excluded.reasons, source = excluded.source`),
    insertCandleIfAbsent: db.prepare(`
      INSERT OR IGNORE INTO candles (asset, tf_ms, start_ts, open, high, low, close, tick_count, max_gap_ms, status, reasons, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    listCandles: db.prepare(`
      SELECT * FROM (
        SELECT * FROM candles WHERE asset = ? AND tf_ms = ? ORDER BY start_ts DESC LIMIT ?
      ) ORDER BY start_ts ASC`),
    getFinalized: db.prepare('SELECT tf_ms, until_ts FROM finalized WHERE asset = ?'),
    setFinalized: db.prepare(`
      INSERT INTO finalized (asset, tf_ms, until_ts) VALUES (?, ?, ?)
      ON CONFLICT (asset, tf_ms) DO UPDATE SET until_ts = excluded.until_ts`),
    bumpQuality: db.prepare(`
      INSERT INTO quality (kind, asset, tf, count) VALUES (?, ?, ?, ?)
      ON CONFLICT (kind, asset, tf) DO UPDATE SET count = count + excluded.count`),
    listQuality: db.prepare('SELECT kind, asset, tf, count FROM quality ORDER BY kind, asset, tf'),
    candleStatusCounts: db.prepare(`
      SELECT asset, tf_ms, status, COUNT(*) AS n FROM candles GROUP BY asset, tf_ms, status`),
    // --- signal engine ---
    finalizedFor: db.prepare('SELECT until_ts FROM finalized WHERE asset = ? AND tf_ms = ?'),
    csvCandleEnd: db.prepare("SELECT MAX(start_ts) + tf_ms AS end_ts FROM candles WHERE asset = ? AND tf_ms = ? AND source = 'csv'"),
    candleStartsInRange: db.prepare(
      'SELECT start_ts FROM candles WHERE asset = ? AND tf_ms = ? AND start_ts >= ? AND start_ts < ? ORDER BY start_ts'
    ),
    // start_ts < T, so every returned candle ended at or before T (candles are aligned).
    candlesBefore: db.prepare(`
      SELECT * FROM (
        SELECT start_ts, open, high, low, close, status FROM candles
        WHERE asset = ? AND tf_ms = ? AND start_ts < ? ORDER BY start_ts DESC LIMIT ?
      ) ORDER BY start_ts ASC`),
    candlesBetween: db.prepare(
      'SELECT start_ts, open, high, low, close, status FROM candles WHERE asset = ? AND tf_ms = ? AND start_ts >= ? AND start_ts < ? ORDER BY start_ts'
    ),
    getEngineState: db.prepare('SELECT last_t FROM engine_state WHERE asset = ? AND tf_ms = ?'),
    setEngineState: db.prepare(`
      INSERT INTO engine_state (asset, tf_ms, last_t) VALUES (?, ?, ?)
      ON CONFLICT (asset, tf_ms) DO UPDATE SET last_t = excluded.last_t`),
    lastSignalTs: db.prepare('SELECT MAX(signal_ts) AS t FROM signals WHERE strategy = ? AND asset = ? AND expiry_ms = ?'),
    insertSignal: db.prepare(`
      INSERT OR IGNORE INTO signals (strategy, asset, tf_ms, expiry_ms, signal_ts, direction, entry_price)
      VALUES (?, ?, ?, ?, ?, ?, ?)`),
    pendingDue: db.prepare(
      "SELECT * FROM signals WHERE asset = ? AND status = 'pending' AND signal_ts + expiry_ms <= ? ORDER BY signal_ts"
    ),
    resolveSignal: db.prepare('UPDATE signals SET status = ?, exit_price = ?, void_reason = ?, resolved_at = ? WHERE id = ?'),
    listSignals: db.prepare(`
      SELECT s.*, a.market_type FROM signals s JOIN assets a ON a.asset = s.asset
      WHERE (?1 IS NULL OR s.asset = ?1) AND (?2 IS NULL OR s.strategy = ?2) AND (?3 IS NULL OR s.status = ?3)
      ORDER BY s.signal_ts DESC, s.id DESC LIMIT ?4`),
    signalSummary: db.prepare(`
      SELECT s.strategy, s.expiry_ms, a.market_type,
        COUNT(*) AS total,
        SUM(s.status = 'win') AS wins, SUM(s.status = 'loss') AS losses, SUM(s.status = 'tie') AS ties,
        SUM(s.status = 'void') AS voids, SUM(s.status = 'pending') AS pending
      FROM signals s JOIN assets a ON a.asset = s.asset
      GROUP BY s.strategy, s.expiry_ms, a.market_type
      ORDER BY s.strategy, s.expiry_ms, a.market_type`),
    addError: db.prepare('INSERT INTO errors (ts, source, kind, message, sample) VALUES (?, ?, ?, ?, ?)'),
    listErrors: db.prepare('SELECT * FROM errors ORDER BY id DESC LIMIT ?'),
  };

  function transaction(fn) {
    db.exec('BEGIN');
    try {
      const out = fn();
      db.exec('COMMIT');
      return out;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  return { db, q, transaction, close: () => db.close() };
}
