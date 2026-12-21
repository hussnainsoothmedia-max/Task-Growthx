// Asset tagging. Quotex marks broker-generated (OTC) feeds with an "_otc"
// suffix in its feed (e.g. "EURUSD_otc") and "(OTC)" in the UI.
// Anything not marked OTC is tagged REAL. "REAL" only means "not flagged OTC":
// the quotes still come through the broker, so treat it as a label, not a guarantee.

const OTC_RE = /(_otc$)|(\(otc\))|(\botc\b)/i;

export function classifyMarket(asset) {
  return OTC_RE.test(asset) ? 'OTC' : 'REAL';
}

export const MARKET_TYPES = Object.freeze(['OTC', 'REAL']);
