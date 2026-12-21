// Local HTTP server. Listens on 127.0.0.1 only. No framework, no dependencies.
//
//   GET  /api/health                      liveness check (used by the extension popup)
//   GET  /api/status                      assets, capture heartbeat, quality totals, recent errors
//   GET  /api/quality                     all data-quality counters + ok/bad candle counts
//   GET  /api/candles?asset=X&tf=1m&limit=300   final candles (+ the live one, flagged)
//   GET  /api/errors?limit=50             recent loud errors
//   POST /api/ticks      {source, sessionId, ticks:[{asset, ts, price, receivedAt}]}
//   POST /api/errors     {kind, message, sample}      (extension reports parse problems)
//   POST /api/heartbeat  {...capture stats}
//   POST /api/import/csv  raw CSV body (see src/csv.js)
//   PUT  /api/assets/:asset  {market_type: "OTC" | "REAL"}   manual override
//   GET  /api/strategies                  the signals under test
//   GET  /api/signals?asset=&strategy=&status=&limit=   signal log (never traded)
//   GET  /api/signals/summary             raw counts per strategy x expiry x OTC/REAL

import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { loadConfig, tfMsFromLabel } from './config.js';
import { openStore } from './db.js';
import { Ingestor } from './ingest.js';
import { parseCsv } from './csv.js';
import { buildLiveCandle } from './candles.js';
import { MARKET_TYPES } from './assets.js';
import { SignalEngine } from './engine.js';
import { STRATEGIES } from './strategies.js';

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(json);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new HttpError(413, `body larger than ${limit} bytes`));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJson(req, limit) {
  const ct = req.headers['content-type'] || '';
  // Requiring JSON forces a CORS preflight from web pages, which we never answer,
  // so a random website cannot inject fake ticks into your local database.
  if (!ct.startsWith('application/json')) throw new HttpError(415, 'content-type must be application/json');
  const text = await readBody(req, limit);
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'body is not valid JSON');
  }
}

/** Only the extension, local pages and local scripts (no Origin header) may write. */
function originAllowed(origin) {
  if (!origin) return true;
  return /^chrome-extension:\/\//.test(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

export function createApp(cfg = loadConfig(), { log = console } = {}) {
  const store = openStore(cfg.dbPath);
  const ingestor = new Ingestor(store, cfg, { log });
  const engine = new SignalEngine(store, cfg, { log });
  ingestor.onAssetUpdated = (asset) => engine.step(asset);
  const { q } = store;
  // Catch up on data recorded before this start (or before the engine existed).
  for (const a of q.listAssets.all()) engine.step(a.asset);

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;

    if (req.method !== 'GET' && !originAllowed(req.headers.origin)) {
      throw new HttpError(403, `origin ${req.headers.origin} not allowed`);
    }

    if (req.method === 'GET' && path === '/') {
      return send(res, 200, {
        app: 'signal-lab',
        stage: 2,
        note: 'Research tool. Records demo chart data and logs test signals. Never places trades. Results page arrives in stage 3.',
        endpoints: ['/api/health', '/api/status', '/api/quality', '/api/candles?asset=EURUSD_otc&tf=1m', '/api/errors',
          '/api/strategies', '/api/signals', '/api/signals/summary'],
      });
    }
    if (req.method === 'GET' && path === '/api/health') return send(res, 200, { ok: true });

    if (req.method === 'GET' && path === '/api/status') {
      return send(res, 200, {
        assets: q.listAssets.all().map((a) => ({ ...a })),
        capture: ingestor.capture,
        quality: ingestor.qualityReport().totals,
        recentErrors: q.listErrors.all(10).map((e) => ({ ...e })),
      });
    }

    if (req.method === 'GET' && path === '/api/quality') return send(res, 200, ingestor.qualityReport());

    if (req.method === 'GET' && path === '/api/errors') {
      const limit = Math.min(Number(url.searchParams.get('limit')) || 50, 500);
      return send(res, 200, q.listErrors.all(limit).map((e) => ({ ...e })));
    }

    if (req.method === 'GET' && path === '/api/candles') {
      const asset = url.searchParams.get('asset');
      if (!asset) throw new HttpError(400, 'asset is required');
      let tfMs;
      try {
        tfMs = tfMsFromLabel(url.searchParams.get('tf') || '1m');
      } catch (err) {
        throw new HttpError(400, err.message);
      }
      const limit = Math.min(Number(url.searchParams.get('limit')) || 300, 5000);
      const candles = q.listCandles.all(asset, tfMs, limit).map((c) => ({
        start: c.start_ts, end: c.start_ts + tfMs, open: c.open, high: c.high, low: c.low, close: c.close,
        tickCount: c.tick_count, maxGapMs: c.max_gap_ms, status: c.status,
        reasons: c.reasons ? c.reasons.split(',') : [], source: c.source,
      }));
      const recent = q.lastTicks.all(asset, 2000);
      const live = recent.length ? buildLiveCandle(recent, tfMs, recent[0].ts) : null;
      return send(res, 200, { asset, tf: url.searchParams.get('tf') || '1m', candles, live });
    }

    if (req.method === 'POST' && path === '/api/ticks') {
      const body = await readJson(req, cfg.maxBodyBytes);
      if (!body || !Array.isArray(body.ticks) || typeof body.source !== 'string') {
        ingestor.recordError('server', 'bad_payload', 'POST /api/ticks needs {source, ticks: []}', body);
        throw new HttpError(400, 'expected {source: string, sessionId?: string, ticks: []}');
      }
      if (body.ticks.length > 50_000) throw new HttpError(413, 'max 50000 ticks per request');
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId.slice(0, 100) : null;
      return send(res, 200, ingestor.ingestTicks(body.ticks, { source: body.source.slice(0, 40), sessionId }));
    }

    if (req.method === 'POST' && path === '/api/errors') {
      const body = await readJson(req, 1_000_000);
      ingestor.recordError('extension', String(body?.kind || 'unknown').slice(0, 60),
        String(body?.message || '').slice(0, 1000), body?.sample ?? null);
      return send(res, 200, { ok: true });
    }

    if (req.method === 'POST' && path === '/api/heartbeat') {
      const body = await readJson(req, 100_000);
      ingestor.capture = { ...body, serverReceivedAt: Date.now() };
      return send(res, 200, { ok: true });
    }

    if (req.method === 'POST' && path === '/api/import/csv') {
      if (!(req.headers['content-type'] || '').startsWith('text/csv')) throw new HttpError(415, 'content-type must be text/csv');
      const text = await readBody(req, cfg.maxBodyBytes);
      let parsed;
      try {
        parsed = parseCsv(text);
      } catch (err) {
        ingestor.recordError('csv', 'csv_rejected', err.message.split('\n')[0], err.lineErrors?.slice(0, 5));
        throw new HttpError(400, err.message);
      }
      if (parsed.kind === 'candles') return send(res, 200, { kind: 'candles', ...ingestor.importCandles(parsed.rows) });
      const summary = ingestor.ingestTicks(parsed.rows.map(({ marketType, ...t }) => t), { source: 'csv' });
      for (const r of parsed.rows) if (r.marketType) q.setMarketType.run(r.marketType, r.asset);
      return send(res, 200, { kind: 'ticks', ...summary });
    }

    if (req.method === 'GET' && path === '/api/strategies') {
      return send(res, 200, {
        signalTf: cfg.signalTf,
        expiries: cfg.expiries,
        strategies: STRATEGIES.map((s) => ({ id: s.id, label: s.label, lookback: s.lookback, baseline: !!s.baseline })),
      });
    }

    if (req.method === 'GET' && path === '/api/signals') {
      const p = url.searchParams;
      const limit = Math.min(Number(p.get('limit')) || 200, 5000);
      const rows = q.listSignals.all(p.get('asset'), p.get('strategy'), p.get('status'), limit);
      return send(res, 200, rows.map((r) => ({ ...r })));
    }

    if (req.method === 'GET' && path === '/api/signals/summary') {
      return send(res, 200, {
        note: 'Counts only. Win rates are shown in stage 3 together with n, a 95% confidence interval and the breakeven line.',
        rows: q.signalSummary.all().map((r) => ({ ...r })),
      });
    }

    const m = path.match(/^\/api\/assets\/(.+)$/);
    if (req.method === 'PUT' && m) {
      const asset = decodeURIComponent(m[1]);
      const body = await readJson(req, 10_000);
      if (!MARKET_TYPES.includes(body?.market_type)) throw new HttpError(400, 'market_type must be OTC or REAL');
      const r = q.setMarketType.run(body.market_type, asset);
      if (r.changes === 0) throw new HttpError(404, `unknown asset ${asset}`);
      return send(res, 200, { asset, market_type: body.market_type });
    }

    throw new HttpError(404, `no route for ${req.method} ${path}`);
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) log.error('[signal-lab] internal error', err);
      if (!res.headersSent) send(res, status, { error: err.message });
    });
  });

  return { server, store, ingestor, engine, close: () => new Promise((r) => server.close(() => { store.close(); r(); })) };
}

// Run directly: node src/server.js
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cfg = loadConfig();
  const { server } = createApp(cfg);
  server.listen(cfg.port, cfg.host, () => {
    console.log(`signal-lab listening on http://${cfg.host === '127.0.0.1' ? 'localhost' : cfg.host}:${cfg.port}`);
    console.log(`database: ${cfg.dbPath}`);
    console.log('Research tool only. It records data and never places trades.');
  });
}
