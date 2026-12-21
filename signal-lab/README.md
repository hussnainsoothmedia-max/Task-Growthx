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
| 1 | Tick capture, SQLite storage, candle builder, data-quality checks, tests | done |
| 2 | Signals (RSI, EMA cross, previous candle, random baseline), resolver, look-ahead test | **done** |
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
- Imported 1m candles are run through the signal engine too (other timeframes are stored only).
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
variables (`MAX_GAP_MS`, `MAX_PRICE_JUMP`, `MAX_CLOCK_JUMP_MS`, `PORT`, `DB_PATH`,
`SIGNAL_TF`, `EXPIRIES`).

Candles align to UTC epoch time: a 1m candle starts at :00 seconds. 13s candles
also align to the epoch, which may not match Quotex's own 13s grid.

## Signals (stage 2)

Signals are **logged, never traded**. The engine runs automatically whenever new
candles become final, and catches up on old data when the server starts.

| id | Rule | Needs |
|---|---|---|
| `rsi14_meanrev` | Wilder RSI(14): UP below 30, DOWN above 70 | 60 clean 1m candles |
| `ema9_21_cross` | EMA 9 crosses above EMA 21: UP. Crosses below: DOWN. Only on the crossing candle | 60 clean 1m candles |
| `prev_candle` | Same direction as the last candle. Flat candle: no signal | 1 clean candle |
| `random` | Coin flip (seeded, so re-runs give the same flips). **The control group** | 1 clean candle |

How a signal works:

- **Decision time T** = the close of each 1m candle (`SIGNAL_TF`). Each signal is
  tested at expiries **1m, 5m and 15m** (`EXPIRIES`).
- **Entry** = close of the candle ending at T. **Exit** = close of the candle ending
  at T + expiry. UP wins if exit > entry, DOWN wins if exit < entry.
  **Equal = tie (refund)**, never a win.
- **Void** if any candle in the expiry window is missing or bad. Voids are counted
  but are neither wins nor losses.
- **No look-ahead.** A signal at T only sees candles that closed at or before T.
  `test/lookahead.test.js` proves it in five ways. One of them feeds "poisoned"
  future candles that throw an error if read. I also planted a one-candle leak on
  purpose, and all five tests failed, so they do catch it.
- **One open signal at a time** per strategy × asset × expiry. Without this, a 15m
  expiry checked every minute would count 15 nearly identical bets and make the
  confidence interval look much tighter than the evidence really is.
- **Defaults are fixed in advance.** Thresholds are textbook values. Tuning them
  on the same data you test on is how fake edges get made. If you change a rule,
  give it a new id so old and new results never mix.
- **Entry at exactly T is idealized.** A real click lands a moment later.

### Sanity check on fake data

Before trusting it, I ran the whole pipeline on a simulated **pure random walk**
(no edge possible): 12 runs of 72 hours each, 144 strategy × expiry results.

- `random` and `prev_candle` at 1m (n ≈ 4,300 each) came out at 48 to 52%, as they should.
- 7 of 144 results (4.9%) landed outside the 95% band. That is the share
  pure chance predicts.
- In one run, **RSI at 5m scored 67.6% on 102 signals on pure random data.**
  That is luck, not an edge. Expect the same on real data: with 24 result cells
  (12 combinations × OTC/REAL), about one will look like an edge by chance alone.
  That is why stage 3 requires n ≥ 1000, a confidence interval, and an
  out-of-sample check.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Is the server up |
| GET | `/api/status` | Assets (with OTC/REAL tag), extension heartbeat, quality totals, recent errors |
| GET | `/api/quality` | All counters + ok/bad candle counts per asset and timeframe |
| GET | `/api/candles?asset=EURUSD_otc&tf=1m&limit=300` | Final candles, plus the forming one marked `live` |
| GET | `/api/errors` | Recent loud errors with samples |
| PUT | `/api/assets/:asset` | Override the tag: `{"market_type":"OTC"}` |
| GET | `/api/strategies` | Signals under test, signal timeframe, expiries |
| GET | `/api/signals?asset=&strategy=&status=&limit=` | Signal log (status: pending, win, loss, tie, void) |
| GET | `/api/signals/summary` | Raw counts per strategy × expiry × OTC/REAL. No win rate yet: that comes in stage 3 with n and a CI |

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
  src/indicators.js RSI (Wilder) and EMA
  src/strategies.js the 4 signals, incl. the random baseline
  src/signals.js    look-ahead-safe history, signal generation, win/loss/tie/void resolver
  src/engine.js     runs strategies on final candles, resolves due signals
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
- **Logging is not proof.** Stage 2 logs and scores signals but shows no win
  rates. A win rate without n and a confidence interval is misleading, so it
  waits for stage 3.
- **Small samples lie.** See the sanity check above: 67.6% on pure noise.
