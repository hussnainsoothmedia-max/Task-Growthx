# Signal Lab

A local research tool. It records short-timeframe price data from your own
Quotex **DEMO** chart and, in later stages, tests whether simple signals beat
the breakeven win rate.

It is a measuring instrument, not a money machine. It never places trades and
never clicks anything on Quotex. Any accuracy number it shows will come with
its sample size and confidence interval, and none of it is guaranteed.

> **Check the Quotex Terms of Service before using this. Use a demo account only.**
> The extension only forwards data on pages whose address contains `demo-trade`.

## Status

| Stage | Contents | State |
|---|---|---|
| 1 | Tick capture, SQLite storage, candle builder, data-quality checks, tests | **done (this)** |
| 2 | Signals (RSI, EMA cross, previous candle, random baseline), resolver, look-ahead test | not started |
| 3 | Results page with Wilson CI, breakeven line, verdicts, in/out-of-sample split | not started |

## Requirements

- Node.js **22.13 or newer** (uses the built-in `node:sqlite`, so nothing native to compile).
  Check with `node --version`. Node 24 LTS works too.
- Google Chrome (or another Chromium browser) for the extension.

## Setup

```bash
cd signal-lab
npm install
npm run dev
```

The server listens on `http://localhost:3000` (local machine only). There are no
npm dependencies yet, so `npm install` is instant. Data is stored in
`data/signal-lab.db`.

Run the tests:

```bash
npm test
```

## Load the extension

1. Open `chrome://extensions` and switch on **Developer mode** (top right).
2. Click **Load unpacked** and pick the `signal-lab/extension` folder.
3. Start the server (`npm run dev`).
4. Open your Quotex **demo** trading page (address contains `/demo-trade`) and
   **reload it** so the extension starts before the chart connects.
5. Click the Signal Lab icon. You should see *Server: running*, *Demo page: yes*
   and *Ticks parsed* going up. The badge shows **ON** (green) or **ERR** (red).

If Quotex opens on a mirror domain that is not in `extension/manifest.json`
(`qxbroker.com`, `quotex.com`, `quotex.io`, `market-qx.pro`), add it to both
`matches` lists and reload the extension.

### How capture works

The extension wraps the page's `WebSocket` and **listens** to the messages your
demo tab already receives. It does not send messages, read cookies or tokens,
or touch the login. Price ticks arrive as frames shaped like
`[["EURUSD_otc", 1766311200.123, 1.08345, 0]]` (asset, Unix seconds, price, extra).

That shape comes from an open-source Quotex client
([pyquotex](https://github.com/cleitonleonel/pyquotex)), not from Quotex
documentation. **I could not test against the live Quotex site from my
environment.** It is tested against a simulated feed in exactly that format. The
first real run on your machine is the actual test.

### If capture does not work: CSV import

If the popup shows format errors, or *Ticks parsed* stays at 0, use manual CSV import:

```bash
npm run import -- path/to/file.csv
```

Two formats are accepted (detected from the header):

```
asset,timestamp,price
EURUSD_otc,1766311200123,1.08345

asset,timeframe,timestamp,open,high,low,close
EURUSD_otc,1m,2026-12-21T10:00:00Z,1.0830,1.0841,1.0827,1.0838
```

- `timestamp`: epoch milliseconds, epoch seconds, or ISO-8601 **with** a timezone.
  A time without a timezone is rejected instead of guessed.
- `timeframe`: `3s`, `5s`, `13s`, `1m`, `5m`, `15m`.
- Optional `market_type` column (`OTC` or `REAL`) overrides the automatic tag.
- One bad row rejects the whole file and lists the line numbers. Nothing is half-imported.
- Import historical ticks for an asset **before** recording it live. Ticks older
  than already-final candles are rejected as late.

## Data quality rules

Bad data is counted and excluded, never silently used.

| Problem | What happens | Counter |
|---|---|---|
| Same tick received twice | Stored once | `duplicate_tick` |
| Tick older than an already-final candle | Rejected | `late_tick` |
| Malformed tick (bad price, timestamp, asset) | Rejected, logged with a sample | `invalid_tick` |
| Price jumps > 5% from the previous tick | Rejected as a glitch | `price_spike` |
| Receive time vs feed time shifts > 3 s (clock drift) | Rejected until the new offset settles | `clock_jump` |
| WebSocket reconnect | Counted. The gap is handled by the candle rules | `reconnect` |
| Stretch > 4 s with no tick inside a candle | Candle marked **bad** | `bad_candle` |
| Candle period with no ticks at all | No candle. Counted as missing | `missing_candle` |
| Quotex changes its message format | Frame rejected, red badge, banner in the server console, entry in `/api/errors` | `errors` table |
| Frames arrive but no ticks recognized for 30 s | Loud error suggesting CSV import | `errors` table |

The first candle after capture starts (or resumes) is always **bad**, because
its start was not observed. A candle only becomes final once a tick after its
end arrives, so it is known that the feed was alive for its full window. Stage 2
signals will only use **ok** candles, and will void any signal whose expiry
window has a bad or missing candle.

Thresholds are in `src/config.js` and can be overridden with environment
variables (`MAX_GAP_MS`, `MAX_PRICE_JUMP`, `MAX_CLOCK_JUMP_MS`, `PORT`, `DB_PATH`).

Candles align to UTC epoch time: a 1m candle starts at :00 seconds. 13s candles
also align to the epoch, which may not match Quotex's own 13s grid.

## API (stage 1)

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Is the server up |
| GET | `/api/status` | Assets (with OTC/REAL tag), extension heartbeat, quality totals, recent errors |
| GET | `/api/quality` | All counters + ok/bad candle counts per asset and timeframe |
| GET | `/api/candles?asset=EURUSD_otc&tf=1m&limit=300` | Final candles, plus the forming one marked `live` |
| GET | `/api/errors` | Recent loud errors with samples |
| PUT | `/api/assets/:asset` | Override the tag: `{"market_type":"OTC"}` |

Writes are accepted only from the extension, localhost pages or local scripts,
so other websites cannot inject fake data.

## Files

```
signal-lab/
  src/config.js     timeframes and data-quality thresholds
  src/candles.js    pure candle builder (bucketing, OHLC, gap and quality rules)
  src/ingest.js     tick validation, dedupe/late/spike/clock checks, candle finalization
  src/db.js         SQLite schema and queries (node:sqlite)
  src/csv.js        strict CSV parser for manual import
  src/assets.js     OTC / REAL tagging
  src/server.js     local HTTP API
  scripts/import-csv.js   CLI for CSV import
  extension/        Chrome MV3 extension (inject, parser, content, background, popup)
  test/             node:test suites
```

## Limits (read this)

- **Demo only.** The extension ignores non-demo pages, but you are responsible
  for checking the Quotex Terms of Service. Automated reading of the page may
  break them even on demo.
- **OTC feeds are generated by the broker.** They are not a real market. A pattern
  found on OTC data says something about the broker's generator, which can change
  at any time without notice. Always compare OTC and REAL results separately.
- **REAL only means "not flagged OTC".** Those quotes still come through Quotex.
- **Demo is not live.** Demo prices, payouts and execution can differ from a real account.
- **The capture format is unofficial** and can change without notice. The tool is
  built to stop and warn when it does, but cannot fix it by itself.
- **Recording is not testing.** Stage 1 only collects data. Nothing here says any
  signal works.
