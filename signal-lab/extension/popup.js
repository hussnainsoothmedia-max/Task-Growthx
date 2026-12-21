const $ = (id) => document.getElementById(id);
const set = (id, text, cls = '') => {
  $(id).textContent = text;
  $(id).className = cls;
};

async function render() {
  try {
    const res = await fetch('http://localhost:3000/api/health');
    set('server', res.ok ? 'running' : `HTTP ${res.status}`, res.ok ? 'ok' : 'bad');
  } catch {
    set('server', 'not reachable: run "npm run dev"', 'bad');
  }

  const { signalLab: s } = await chrome.storage.session.get('signalLab');
  if (!s) return;
  const c = s.capture || {};
  set('demo', c.isDemo ? 'yes' : 'no (capture off)', c.isDemo ? 'ok' : 'bad');
  set('frames', String(c.framesSeen ?? 0));
  set('parsed', String(c.ticksParsed ?? 0));
  set('sent', String(s.ticksSent ?? 0));
  set('queue', `${s.queued ?? 0} / ${s.ticksDropped ?? 0}`, s.ticksDropped ? 'bad' : '');
  set('schema', String(c.schemaErrors ?? 0), c.schemaErrors ? 'bad' : '');
  $('error').textContent = s.lastError || c.lastError || '';
}

render();
setInterval(render, 2000);
