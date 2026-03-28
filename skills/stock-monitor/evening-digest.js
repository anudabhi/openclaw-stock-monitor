import { readFileSync, existsSync } from "fs";
import { fetchIndices, fetchGainersLosers, fetchMarketBreadth, calculatePortfolio, nowIST } from "./stock-data.js";
import { sendMessage } from "./telegram.js";

async function main() {
  const now = nowIST();
  const dateStr = now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short", year: "numeric" });

  const lines = [`🌆 *Evening Digest — ${dateStr}*\n`];

  // Index close levels
  lines.push("📊 *Market Close Levels*");
  const indices = await fetchIndices();
  for (const idx of indices) {
    if (!idx.price) continue;
    const sign = idx.change >= 0 ? "+" : "";
    lines.push(
      `*${idx.name}:* ₹${idx.price.toFixed(2)}  ${idx.change >= 0 ? "🟢" : "🔴"} ${sign}${idx.change?.toFixed(2)} (${sign}${idx.changePct?.toFixed(2)}%)`
    );
  }

  // Market breadth
  const breadth = await fetchMarketBreadth();
  if (breadth) {
    lines.push(
      `\n📊 *Market Breadth*\n` +
      `🟢 Advances: ${breadth.advances}  🔴 Declines: ${breadth.declines}  ⚪ Unchanged: ${breadth.unchanged}`
    );
  }

  // Top movers
  const { gainers, losers } = await fetchGainersLosers();
  lines.push("\n📈 *Top Gainers*");
  for (const g of gainers) {
    lines.push(`🟢 *${g.symbol.replace(".NS", "")}* ₹${g.price.toFixed(2)} (+${g.changePct.toFixed(2)}%)`);
  }
  lines.push("\n📉 *Top Losers*");
  for (const l of losers) {
    lines.push(`🔴 *${l.symbol.replace(".NS", "")}* ₹${l.price.toFixed(2)} (${l.changePct.toFixed(2)}%)`);
  }

  // Portfolio P&L if holdings exist
  const portfolioPath = new URL("../../data/portfolio.json", import.meta.url).pathname;
  if (existsSync(portfolioPath)) {
    try {
      const holdings = JSON.parse(readFileSync(portfolioPath, "utf-8"));
      if (holdings.length > 0) {
        const portfolio = await calculatePortfolio(holdings);
        const pIcon = portfolio.totalPnl >= 0 ? "🟢" : "🔴";
        lines.push(
          `\n💼 *Portfolio Summary*\n` +
          `Invested: ₹${portfolio.totalInvested.toLocaleString("en-IN", { maximumFractionDigits: 0 })}\n` +
          `Current:  ₹${portfolio.totalCurrent.toLocaleString("en-IN", { maximumFractionDigits: 0 })}\n` +
          `P&L: ${pIcon} ₹${portfolio.totalPnl.toFixed(2)} (${portfolio.totalPnlPct.toFixed(2)}%)`
        );
      }
    } catch (err) {
      console.warn("Could not load portfolio:", err.message);
    }
  }

  lines.push("\n_Not financial advice._");

  await sendMessage(lines.join("\n"));
  console.log("Evening digest sent.");
}

main().catch((err) => {
  console.error("evening-digest error:", err.message);
  process.exit(1);
});
