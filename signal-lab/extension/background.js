// Service worker: the only part that talks to the local server.
// Buffers ticks while the server is down and retries; reports what it dropped.

const SERVER = 'http://localhost:3000';
const MAX_BUFFER = 50000;

let queue = [];
let sessionId = null;
let sending = false;
const status = {
  serverOk: null,
  ticksSent: 0,
  ticksDropped: 0,
  lastServerSummary: null,
  lastError: null,
  capture: null,
  updatedAt: null,
};

function save() {
  status.updatedAt = Date.now();
  status.queued = queue.length;
  chrome.storage.session.set({ signalLab: status });
  const bad = status.serverOk === false || (status.capture && status.capture.schemaErrors > 0) || status.lastError;
  const on = status.capture && status.capture.isDemo && status.capture.ticksParsed > 0;
  chrome.action.setBadgeText({ text: bad ? 'ERR' : on ? 'ON' : '' });
  chrome.action.setBadgeBackgroundColor({ color: bad ? '#b91c1c' : '#15803d' });
}

async function post(path, body) {
  const res = await fetch(SERVER + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return json;
}

async function flush() {
  if (sending || !queue.length) return;
  sending = true;
  const batch = queue.slice(0, 5000);
  try {
    const summary = await post('/api/ticks', { source: 'extension', sessionId, ticks: batch });
    queue = queue.slice(batch.length);
    status.serverOk = true;
    status.ticksSent += batch.length;
    status.lastServerSummary = summary;
    status.lastError = null;
  } catch (err) {
    status.serverOk = false;
    status.lastError = `Server: ${err.message}`;
  } finally {
    sending = false;
    save();
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'ticks') {
    if (msg.sessionId) sessionId = msg.sessionId;
    queue.push(...msg.ticks);
    if (queue.length > MAX_BUFFER) {
      const drop = queue.length - MAX_BUFFER;
      queue = queue.slice(drop);
      status.ticksDropped += drop;
    }
    flush();
  } else if (msg.type === 'error') {
    status.lastError = msg.message;
    post('/api/errors', { kind: msg.kind, message: msg.message, sample: msg.sample }).catch(() => {});
    save();
  } else if (msg.type === 'heartbeat') {
    status.capture = msg.stats;
    post('/api/heartbeat', { ...msg.stats, ticksSent: status.ticksSent, ticksDropped: status.ticksDropped, queued: queue.length })
      .then(() => { status.serverOk = true; })
      .catch(() => { status.serverOk = false; })
      .finally(save);
    flush(); // retry anything left over
  }
});
