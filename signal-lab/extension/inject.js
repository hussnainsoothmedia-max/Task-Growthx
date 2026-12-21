// Runs in the PAGE context (MAIN world) at document_start.
// It wraps window.WebSocket only to LISTEN to incoming messages that the page
// already receives. It never sends anything, never clicks, never reads cookies
// or tokens, and forwards nothing unless the page is a DEMO trading page.
(() => {
  if (window.__signalLabInstalled) return;
  window.__signalLabInstalled = true;

  const isDemoPage = () => /demo-trade/i.test(location.pathname);
  const post = (msg) => window.postMessage({ __signalLab: 1, ...msg }, location.origin);
  const decoder = new TextDecoder('utf-8');
  const NativeWebSocket = window.WebSocket;
  let counter = 0;

  post({ type: 'hello', isDemo: isDemoPage() });

  function forward(sid, binary, text) {
    if (!isDemoPage()) return; // re-checked per frame: the site is a single-page app
    const receivedAt = Date.now();
    post({ type: 'frame', sid, binary, text, receivedAt });
  }

  class SignalLabWebSocket extends NativeWebSocket {
    constructor(...args) {
      super(...args);
      const sid = `${Date.now().toString(36)}-${counter++}`;
      post({ type: 'open', sid, isDemo: isDemoPage() });
      this.addEventListener('message', (ev) => {
        const d = ev.data;
        if (typeof d === 'string') {
          if (d.length < 65536) forward(sid, false, d);
        } else if (d instanceof ArrayBuffer) {
          forward(sid, true, decoder.decode(d));
        } else if (d instanceof Blob) {
          d.arrayBuffer().then((b) => forward(sid, true, decoder.decode(b)));
        }
      });
      this.addEventListener('close', () => post({ type: 'close', sid }));
    }
  }
  window.WebSocket = SignalLabWebSocket;
})();
