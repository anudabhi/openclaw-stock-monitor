/**
 * NSE India API client — powered by stock-nse-india.
 * Handles Akamai bot protection internally via cookie rotation.
 */

import { NseIndia } from 'stock-nse-india';

const nse = new NseIndia();

// ── Supported index symbols ───────────────────────────────────────────────
export const INDEX_SYMBOLS = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'SENSEX'];

export function isIndex(symbol) {
  return INDEX_SYMBOLS.includes(symbol.toUpperCase());
}

/**
 * Fetch raw option chain for an index or equity symbol.
 * Pass expiry (e.g. "07-Apr-2026") to get a specific expiry's data.
 */
export async function fetchOptionChain(symbol, expiry) {
  const upper = symbol.toUpperCase();
  return isIndex(upper)
    ? nse.getIndexOptionChain(upper, expiry ?? undefined)
    : nse.getEquityOptionChain(upper, expiry ?? undefined);
}

/**
 * Parse the raw NSE option chain into a cleaner structure.
 */
export function parseOptionChain(raw, expiry) {
  const records = raw?.records;
  if (!records) throw new Error('Invalid NSE response');

  const expiryDates = records.expiryDates ?? [];
  const targetExpiry = expiry ?? expiryDates[0];
  const underlying = records.underlyingValue ?? 0;

  const rows = (records.data ?? []).filter(r => r.expiryDates === targetExpiry);

  let totalCEOI = 0, totalPEOI = 0;
  let strikes = rows.map(row => {
    const ce = row.CE ?? {};
    const pe = row.PE ?? {};
    totalCEOI += ce.openInterest ?? 0;
    totalPEOI += pe.openInterest ?? 0;
    return {
      strike: row.strikePrice,
      ce: {
        oi:    ce.openInterest ?? 0,
        oiChg: ce.changeinOpenInterest ?? 0,
        vol:   ce.totalTradedVolume ?? 0,
        ltp:   ce.lastPrice ?? 0,
        iv:    ce.impliedVolatility ?? 0,
        bid:   ce.bidprice ?? 0,
        ask:   ce.askPrice ?? 0,
      },
      pe: {
        oi:    pe.openInterest ?? 0,
        oiChg: pe.changeinOpenInterest ?? 0,
        vol:   pe.totalTradedVolume ?? 0,
        ltp:   pe.lastPrice ?? 0,
        iv:    pe.impliedVolatility ?? 0,
        bid:   pe.bidprice ?? 0,
        ask:   pe.askPrice ?? 0,
      },
    };
  }).sort((a, b) => a.strike - b.strike);

  const atm = strikes.reduce((best, s) =>
    Math.abs(s.strike - underlying) < Math.abs(best.strike - underlying) ? s : best,
    strikes[0] ?? { strike: 0 }
  ).strike;

  // Keep only 25 ITM + ATM + 25 OTM
  const atmIdx = strikes.findIndex(s => s.strike === atm);
  if (atmIdx !== -1) {
    strikes = strikes.slice(Math.max(0, atmIdx - 25), atmIdx + 26);
  }

  const maxPain = calcMaxPain(strikes);
  const pcr = totalCEOI > 0 ? totalPEOI / totalCEOI : 0;

  return {
    underlying,
    expiry: targetExpiry,
    expiryDates,
    atm,
    pcr: +pcr.toFixed(2),
    maxPain,
    totalCEOI,
    totalPEOI,
    strikes,
  };
}

function calcMaxPain(strikes) {
  if (!strikes.length) return 0;
  let minLoss = Infinity, maxPainStrike = strikes[0].strike;

  for (const candidate of strikes) {
    let loss = 0;
    for (const s of strikes) {
      if (s.strike < candidate.strike) loss += s.ce.oi * (candidate.strike - s.strike);
      if (s.strike > candidate.strike) loss += s.pe.oi * (s.strike - candidate.strike);
    }
    if (loss < minLoss) { minLoss = loss; maxPainStrike = candidate.strike; }
  }
  return maxPainStrike;
}
