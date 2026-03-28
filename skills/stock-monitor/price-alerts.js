import { checkPriceAlerts } from "./stock-data.js";
import { sendPriceAlert } from "./telegram.js";
import {
  listAlerts,
  createAlert,
  deleteAlert,
  markAlertsFired,
} from "../../src/db/alerts.js";

// Re-export for backwards-compat
export { listAlerts as loadAlerts, createAlert as addAlert, deleteAlert as removeAlert };

async function runAlertCheck() {
  const alerts = listAlerts();
  if (alerts.length === 0) {
    console.log("No active alerts.");
    return;
  }
  const fired = await checkPriceAlerts(alerts);
  if (fired.length === 0) {
    console.log("No alerts triggered.");
    return;
  }
  for (const alert of fired) {
    console.log(`Alert triggered: ${alert.symbol} ${alert.direction} ₹${alert.targetPrice}`);
    await sendPriceAlert(alert);
  }
  markAlertsFired(fired.map((a) => a.id));
  console.log(`Marked ${fired.length} alert(s) as sent.`);
}

// CLI interface
const [,, cmd, ...args] = process.argv;

if (cmd === "add") {
  const [symbol, price, direction] = args;
  if (!symbol || !price || !direction) {
    console.error("Usage: node price-alerts.js add <SYMBOL> <PRICE> <above|below>");
    process.exit(1);
  }
  createAlert(symbol, price, direction);
} else if (cmd === "list") {
  const alerts = listAlerts();
  if (alerts.length === 0) {
    console.log("No active alerts.");
  } else {
    for (const a of alerts) {
      console.log(`[${a.id}] ${a.symbol} ${a.direction} ₹${a.targetPrice}`);
    }
  }
} else if (cmd === "remove") {
  const [id] = args;
  if (!id) { console.error("Usage: node price-alerts.js remove <id>"); process.exit(1); }
  deleteAlert(id);
} else {
  runAlertCheck().catch((err) => {
    console.error("price-alerts error:", err.message);
    process.exit(1);
  });
}
