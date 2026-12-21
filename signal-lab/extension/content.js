// Isolated-world content script: receives raw frames from inject.js, parses them
// with SignalLabParser, batches ticks, and hands them to the background worker
// (which talks to http://localhost:3000).
(() => {
  const BATCH_MS = 1000;
  const HEARTBEAT_MS = 5000;
  const WATCHDOG_MS = 30000;

  const stats = {
    isDemo: false,
    framesSeen: 0,
    framesIgnored: 0,
    tickFrames: 0,
    ticksParsed: 0,
    schemaErrors: 0,
    extraFieldWarnings: 0,
    sockets: 0,
    firstFrameAt: null,
    lastTickAt: null,
    lastError: null,
  };
  let buffer = [];
  let sessionId = null;
  let watchdogFired = false;

  const send = (msg) => {
    try {
      chrome.runtime.sendMessage(msg).catch(() => {});
    } catch {
      // Extension was reloaded; this old content script can no longer talk to it. Reload the tab.
    }
  };

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || ev.data.__signalLab !== 1) return;
    const m = ev.data;

    if (m.type === 'hello' || m.type === 'open') stats.isDemo = !!m.isDemo;
    if (m.type === 'open') {
      stats.sockets++;
      sessionId = m.sid;
      return;
    }
    if (m.type !== 'frame') return;

    stats.framesSeen++;
    stats.firstFrameAt ??= Date.now();
    const r = SignalLabParser.parseFrame(m.text);

    if (r.kind === 'ignored') {
      stats.framesIgnored++;
    } else if (r.kind === 'schema_error') {
      stats.schemaErrors++;
      stats.lastError = r.error;
      // Report every 1st, 10th, 100th... error so a format change is loud but not a flood.
      if (Number.isInteger(Math.log10(stats.schemaErrors))) {
        send({ type: 'error', kind: 'schema_error', message: `Quotex frame format not recognized: ${r.error}`, sample: r.sample });
      }
    } else {
      stats.tickFrames++;
      for (const t of r.ticks) {
        if (t.extraFields) stats.extraFieldWarnings++;
        buffer.push({ asset: t.asset, ts: t.ts, price: t.price, receivedAt: m.receivedAt });
      }
      stats.ticksParsed += r.ticks.length;
      stats.lastTickAt = Date.now();
    }
  });

  setInterval(() => {
    if (!buffer.length) return;
    const ticks = buffer;
    buffer = [];
    send({ type: 'ticks', sessionId, ticks });
  }, BATCH_MS);

  setInterval(() => {
    // Watchdog: frames are flowing but nothing looks like a price tick.
    if (!watchdogFired && stats.isDemo && stats.firstFrameAt && stats.ticksParsed === 0 &&
        Date.now() - stats.firstFrameAt > WATCHDOG_MS && stats.framesSeen > 20) {
      watchdogFired = true;
      stats.lastError = 'No price ticks recognized in 30s while frames are flowing. The data format may have changed. Use CSV import instead.';
      send({ type: 'error', kind: 'no_ticks_recognized', message: stats.lastError, sample: null });
    }
    send({ type: 'heartbeat', stats: { ...stats, url: location.host } });
  }, HEARTBEAT_MS);
})();
