const YAHOO_HOSTS = [
  "https://query1.finance.yahoo.com",
  "https://query2.finance.yahoo.com",
];
const HEADERS = { "User-Agent": "Mozilla/5.0" };

const NIFTY50 = [
  "RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS", "ICICIBANK.NS",
  "HINDUNILVR.NS", "SBIN.NS", "BHARTIARTL.NS", "ITC.NS", "KOTAKBANK.NS",
  "LT.NS", "AXISBANK.NS", "WIPRO.NS", "ASIANPAINT.NS", "MARUTI.NS",
  "TITAN.NS", "NESTLEIND.NS", "ULTRACEMCO.NS", "BAJFINANCE.NS", "HCLTECH.NS",
  "ADANIENT.NS", "ONGC.NS", "NTPC.NS", "POWERGRID.NS",
  "COALINDIA.NS", "JSWSTEEL.NS", "TATASTEEL.NS", "TECHM.NS", "DRREDDY.NS",
];

const INDICES = {
  "Nifty 50":  "%5ENSEI",
  "Sensex":    "%5EBSESN",
  "Bank Nifty": "%5ENSEBANK",
  "India VIX": "%5EINDIAVIX",
  "Nifty IT":  "%5ECNXIT",
};

export function nowIST() {
  return new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
}

export function isMarketOpen() {
  const now = nowIST();
  const day = now.getDay(); // 0=Sun, 6=Sat
  if (day === 0 || day === 6) return false;
  const h = now.getHours();
  const m = now.getMinutes();
  const mins = h * 60 + m;
  return mins >= 9 * 60 + 15 && mins <= 15 * 60 + 30;
}

export function isTodayExpiry() {
  return nowIST().getDay() === 4; // Thursday
}

export function isTomorrowExpiry() {
  return nowIST().getDay() === 3; // Wednesday
}

export function formatCurrency(val) {
  if (val == null || isNaN(val)) return "N/A";
  const abs = Math.abs(val);
  if (abs >= 1e7) return `₹${(val / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `₹${(val / 1e5).toFixed(2)} L`;
  return `₹${val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatChange(change, pct) {
  if (change == null) return "";
  const icon = change >= 0 ? "🟢" : "🔴";
  const sign = change >= 0 ? "+" : "";
  return `${icon} ${sign}${change.toFixed(2)} (${sign}${pct.toFixed(2)}%)`;
}

export async function fetchQuote(symbol) {
  for (let attempt = 0; attempt < YAHOO_HOSTS.length; attempt++) {
    const url = `${YAHOO_HOSTS[attempt]}/v8/finance/chart/${symbol}`;
    try {
      const res = await fetch(url, { headers: HEADERS });

      // On 404/429/5xx try next host after a short backoff
      if (!res.ok) {
        if (attempt + 1 < YAHOO_HOSTS.length) {
          await delay(400 * (attempt + 1));
          continue;
        }
        console.warn(`[fetchQuote] HTTP ${res.status} for ${symbol} (all hosts tried)`);
        return null;
      }

      const data = await res.json();
      const meta = data?.chart?.result?.[0]?.meta;
      if (!meta) return null;

      const price = meta.regularMarketPrice;
      const prevClose = meta.previousClose ?? meta.chartPreviousClose;
      if (!price) {
        console.warn(`[fetchQuote] No price for ${symbol}`);
        return null;
      }

      const change = price - prevClose;
      const changePct = (change / prevClose) * 100;
      return {
        symbol,
        name: meta.shortName ?? symbol,
        price,
        prevClose,
        change,
        changePct,
        high: meta.regularMarketDayHigh,
        low: meta.regularMarketDayLow,
        volume: meta.regularMarketVolume,
      };
    } catch (err) {
      if (attempt + 1 < YAHOO_HOSTS.length) {
        await delay(400 * (attempt + 1));
        continue;
      }
      console.warn(`[fetchQuote] Error for ${symbol}:`, err.message);
      return null;
    }
  }
  return null;
}

async function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function fetchMultipleQuotes(symbols, batchSize = 5, delayMs = 300) {
  const results = [];
  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    const settled = await Promise.allSettled(batch.map(fetchQuote));
    for (const r of settled) {
      if (r.status === "fulfilled" && r.value) results.push(r.value);
    }
    if (i + batchSize < symbols.length) await delay(delayMs);
  }
  return results;
}

export async function fetchIndices() {
  const entries = Object.entries(INDICES);
  const quotes = await Promise.allSettled(
    entries.map(([, sym]) => fetchQuote(sym))
  );
  return entries.map(([name], i) => ({
    name,
    ...(quotes[i].status === "fulfilled" ? quotes[i].value : {}),
  }));
}

export async function fetchGainersLosers() {
  const quotes = await fetchMultipleQuotes(NIFTY50);
  const sorted = quotes.sort((a, b) => b.changePct - a.changePct);
  return {
    gainers: sorted.slice(0, 5),
    losers: sorted.slice(-5).reverse(),
  };
}

export async function fetchMarketBreadth() {
  try {
    const res = await fetch(
      "https://www.nseindia.com/api/allIndices",
      {
        headers: {
          "User-Agent": "Mozilla/5.0",
          Referer: "https://www.nseindia.com",
          Accept: "application/json",
        },
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const nifty = data?.data?.find((d) => d.index === "NIFTY 50");
    if (!nifty) return null;
    return {
      advances: nifty.advances,
      declines: nifty.declines,
      unchanged: nifty.unchanged,
    };
  } catch (err) {
    console.warn("[fetchMarketBreadth] Error:", err.message);
    return null;
  }
}

export async function calculatePortfolio(holdings) {
  const symbols = holdings.map((h) => h.symbol);
  const quotes = await fetchMultipleQuotes(symbols);
  const quoteMap = Object.fromEntries(quotes.map((q) => [q.symbol, q]));

  let totalInvested = 0;
  let totalCurrent = 0;

  const positions = holdings.map((h) => {
    const q = quoteMap[h.symbol];
    const invested = h.qty * h.buyPrice;
    const current = q ? h.qty * q.price : invested;
    const pnl = current - invested;
    const pnlPct = (pnl / invested) * 100;
    totalInvested += invested;
    totalCurrent += current;
    return { ...h, quote: q ?? null, invested, current, pnl, pnlPct };
  });

  return {
    positions,
    totalInvested,
    totalCurrent,
    totalPnl: totalCurrent - totalInvested,
    totalPnlPct: ((totalCurrent - totalInvested) / totalInvested) * 100,
  };
}

export async function checkPriceAlerts(alerts) {
  const symbols = [...new Set(alerts.map((a) => a.symbol))];
  const quotes = await fetchMultipleQuotes(symbols);
  const quoteMap = Object.fromEntries(quotes.map((q) => [q.symbol, q]));

  const fired = [];
  for (const alert of alerts) {
    const q = quoteMap[alert.symbol];
    if (!q) continue;
    const triggered =
      (alert.direction === "above" && q.price >= alert.targetPrice) ||
      (alert.direction === "below" && q.price <= alert.targetPrice);
    if (triggered) {
      fired.push({ ...alert, price: q.price, change: q.change, changePct: q.changePct, high: q.high, low: q.low });
    }
  }
  return fired;
}

// Allow running directly for a quick test
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const quote = await fetchQuote("RELIANCE.NS");
  console.log(quote);
}
