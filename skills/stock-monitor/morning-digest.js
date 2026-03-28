import { fetchIndices, fetchGainersLosers, isTodayExpiry, isTomorrowExpiry, nowIST } from "./stock-data.js";
import { sendMessage } from "./telegram.js";

async function main() {
  const now = nowIST();
  const dateStr = now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short", year: "numeric" });

  const lines = [`📅 *Morning Digest — ${dateStr}*\n`];

  // F&O expiry warning
  if (isTodayExpiry()) {
    lines.push("⚠️ *Today is F&O Expiry (Thursday)!* Close/roll positions before 3:30 PM IST.\n");
  } else if (isTomorrowExpiry()) {
    lines.push("⚠️ *Tomorrow is F&O Expiry (Thursday).* Plan your positions today.\n");
  }

  lines.push("📊 *Index Levels (Pre-open)*");

  const indices = await fetchIndices();
  for (const idx of indices) {
    if (!idx.price) continue;
    const sign = idx.change >= 0 ? "+" : "";
    lines.push(
      `*${idx.name}:* ₹${idx.price.toFixed(2)}  ${idx.change >= 0 ? "🟢" : "🔴"} ${sign}${idx.change?.toFixed(2)} (${sign}${idx.changePct?.toFixed(2)}%)`
    );
  }

  lines.push("\n🕘 *Market opens at 9:15 AM IST*");

  // Gainers & Losers
  lines.push("\n📈 *Top Gainers (Nifty 50)*");
  const { gainers, losers } = await fetchGainersLosers();
  for (const g of gainers) {
    lines.push(`🟢 *${g.symbol.replace(".NS", "")}* ₹${g.price.toFixed(2)} (+${g.changePct.toFixed(2)}%)`);
  }

  lines.push("\n📉 *Top Losers (Nifty 50)*");
  for (const l of losers) {
    lines.push(`🔴 *${l.symbol.replace(".NS", "")}* ₹${l.price.toFixed(2)} (${l.changePct.toFixed(2)}%)`);
  }

  lines.push("\n_Not financial advice._");

  await sendMessage(lines.join("\n"));
  console.log("Morning digest sent.");
}

main().catch((err) => {
  console.error("morning-digest error:", err.message);
  process.exit(1);
});
