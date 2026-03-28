import { nowIST, isTodayExpiry, isTomorrowExpiry } from "./stock-data.js";
import { sendMessage } from "./telegram.js";

async function main() {
  const now = nowIST();

  if (isTodayExpiry()) {
    const text =
      `🚨 *F&O Expiry Day — Thursday*\n\n` +
      `Today is weekly F&O expiry. Key timings:\n` +
      `• 9:15 AM — Market opens\n` +
      `• 3:00 PM — Rollover deadline (recommended)\n` +
      `• 3:30 PM — Market closes / expiry settlement\n\n` +
      `Checklist:\n` +
      `☐ Review open option positions\n` +
      `☐ Close or roll positions before 3 PM\n` +
      `☐ Check margin requirements\n` +
      `☐ Watch for high volatility near close\n\n` +
      `_Not financial advice._`;
    await sendMessage(text);
    console.log("F&O Thursday expiry alert sent.");
  } else if (isTomorrowExpiry()) {
    const text =
      `⚠️ *F&O Expiry Tomorrow (Thursday)*\n\n` +
      `Plan ahead for weekly F&O expiry:\n` +
      `• Decide on close/hold/roll strategy today\n` +
      `• Check open interest and positions\n` +
      `• Ensure adequate margin for overnight\n` +
      `• Avoid initiating fresh positions today if unsure\n\n` +
      `_Not financial advice._`;
    await sendMessage(text);
    console.log("F&O Wednesday advance warning sent.");
  } else {
    const day = now.toLocaleDateString("en-IN", { weekday: "long" });
    console.log(`No F&O expiry alert today (${day}). Skipping.`);
  }
}

main().catch((err) => {
  console.error("fno-expiry error:", err.message);
  process.exit(1);
});
