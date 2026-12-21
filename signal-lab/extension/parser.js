// Quotex frame parser. Shared by the extension (content script) and the Node tests.
//
// Observed format (from the open-source pyquotex client, NOT official docs, so
// it can change at any time): price ticks arrive as socket.io binary frames
// whose bytes decode to
//     <control byte 0x04>[["EURUSD_otc", 1766300000.123, 1.08345, 0], ...]
// i.e. [asset, unix seconds (float), price, extra number]. Text frames such as
// 42["quotes/stream", [[...]]] are accepted in the same shape.
//
// Rules:
// - A frame that does not look like ticks is IGNORED and counted (most frames are
//   unrelated: balance, history, heartbeats).
// - A frame that LOOKS like ticks (array of arrays starting with a string) but has
//   wrong types or units is a SCHEMA ERROR: the whole frame is rejected and the
//   error is reported loudly. We never guess at a changed format.
(function (root) {
  const MIN_SEC = 1_500_000_000; // 2017
  const MAX_SEC = 4_100_000_000; // 2099

  function stripPrefix(text) {
    let i = 0;
    while (i < text.length && text.charCodeAt(i) < 0x20) i++; // binary control bytes
    return text.slice(i);
  }

  function tryJson(s) {
    try {
      return { ok: true, value: JSON.parse(s) };
    } catch {
      return { ok: false };
    }
  }

  const isTickShaped = (v) => Array.isArray(v) && v.length > 0 && Array.isArray(v[0]) && typeof v[0][0] === 'string';

  function convertRows(rows) {
    const ticks = [];
    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 3) throw new Error(`tick row has ${Array.isArray(row) ? row.length : 'no'} fields, expected >= 3`);
      const [asset, sec, price] = row;
      if (typeof asset !== 'string' || asset.length === 0 || asset.length > 40) throw new Error('asset is not a short string');
      if (typeof sec !== 'number' || !Number.isFinite(sec)) throw new Error('timestamp is not a number');
      if (sec > 1e11) throw new Error('timestamp looks like milliseconds, expected seconds: format changed');
      if (sec < MIN_SEC || sec > MAX_SEC) throw new Error(`timestamp ${sec} is not a plausible unix time in seconds`);
      if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) throw new Error(`price ${price} is not a positive number`);
      ticks.push({ asset, ts: Math.round(sec * 1000), price, extraFields: row.length !== 4 });
    }
    return ticks;
  }

  /**
   * @param {string} text decoded frame text
   * @returns {{kind:'ticks', ticks:object[]} | {kind:'ignored'} | {kind:'schema_error', error:string, sample:string}}
   */
  function parseFrame(text) {
    if (typeof text !== 'string' || text.length === 0) return { kind: 'ignored' };
    const body = stripPrefix(text);
    let payload = null;

    if (body[0] === '[') {
      const j = tryJson(body);
      if (!j.ok) return { kind: 'ignored' };
      payload = j.value;
    } else {
      // socket.io text event: 42["event", data] (optionally with namespace/ack digits)
      const m = body.match(/^\d+(?:-)?(\[.*)$/s);
      if (!m) return { kind: 'ignored' };
      const j = tryJson(m[1]);
      if (!j.ok || !Array.isArray(j.value) || j.value[0] !== 'quotes/stream') return { kind: 'ignored' };
      payload = j.value[1];
      if (payload && payload._placeholder) return { kind: 'ignored' }; // data follows in a binary frame
    }

    if (!isTickShaped(payload)) return { kind: 'ignored' };
    try {
      return { kind: 'ticks', ticks: convertRows(payload) };
    } catch (err) {
      return { kind: 'schema_error', error: err.message, sample: body.slice(0, 500) };
    }
  }

  const api = { parseFrame };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SignalLabParser = api;
})(globalThis);
