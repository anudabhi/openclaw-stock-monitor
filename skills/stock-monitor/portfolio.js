import { calculatePortfolio } from "./stock-data.js";
import { sendPortfolioUpdate } from "./telegram.js";
import {
  listHoldings,
  upsertHolding,
  removeHolding,
} from "../../src/db/portfolio.js";

// Re-export for backwards-compat
export { listHoldings as loadPortfolio, upsertHolding as addHolding, removeHolding };

async function showPortfolio() {
  const holdings = listHoldings();
  if (holdings.length === 0) {
    console.log("Portfolio is empty. Add holdings with: node portfolio.js add <SYMBOL> <QTY> <BUY_PRICE>");
    return;
  }
  const portfolio = await calculatePortfolio(holdings);

  console.log("\n--- Portfolio P&L ---");
  for (const p of portfolio.positions) {
    const icon = p.pnl >= 0 ? "+" : "";
    console.log(
      `${p.symbol.padEnd(18)} ${p.qty} @ ₹${p.buyPrice}  |  LTP: ₹${p.quote?.price?.toFixed(2) ?? "N/A"}  |  P&L: ${icon}₹${p.pnl.toFixed(2)} (${icon}${p.pnlPct.toFixed(2)}%)`
    );
  }
  const totalIcon = portfolio.totalPnl >= 0 ? "+" : "";
  console.log(`\nTotal Invested: ₹${portfolio.totalInvested.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`);
  console.log(`Current Value:  ₹${portfolio.totalCurrent.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`);
  console.log(`Net P&L:        ${totalIcon}₹${portfolio.totalPnl.toFixed(2)} (${totalIcon}${portfolio.totalPnlPct.toFixed(2)}%)`);

  await sendPortfolioUpdate(portfolio);
}

// CLI interface
const [,, cmd, ...args] = process.argv;

if (cmd === "add") {
  const [symbol, qty, buyPrice] = args;
  if (!symbol || !qty || !buyPrice) {
    console.error("Usage: node portfolio.js add <SYMBOL> <QTY> <BUY_PRICE>");
    process.exit(1);
  }
  upsertHolding(symbol, qty, buyPrice);
} else if (cmd === "remove") {
  const [symbol] = args;
  if (!symbol) { console.error("Usage: node portfolio.js remove <SYMBOL>"); process.exit(1); }
  removeHolding(symbol);
} else if (cmd === "list") {
  const holdings = listHoldings();
  if (holdings.length === 0) {
    console.log("Portfolio is empty.");
  } else {
    for (const h of holdings) {
      console.log(`${h.symbol}: ${h.qty} units @ ₹${h.buyPrice}`);
    }
  }
} else {
  showPortfolio().catch((err) => {
    console.error("portfolio error:", err.message);
    process.exit(1);
  });
}
