const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const API_BASE = `https://api.telegram.org/bot${BOT_TOKEN}`;
const MAX_LEN = 4000;

async function apiCall(method, body) {
  const res = await fetch(`${API_BASE}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`Telegram API error: ${JSON.stringify(data)}`);
  return data.result;
}

export async function sendMessage(text) {
  if (!BOT_TOKEN || !CHAT_ID) {
    console.error("[telegram] Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID");
    return;
  }
  try {
    if (text.length <= MAX_LEN) {
      return await apiCall("sendMessage", {
        chat_id: CHAT_ID,
        text,
        parse_mode: "Markdown",
      });
    }
    // Chunk long messages
    const chunks = [];
    let remaining = text;
    while (remaining.length > 0) {
      chunks.push(remaining.slice(0, MAX_LEN));
      remaining = remaining.slice(MAX_LEN);
    }
    let last;
    for (const chunk of chunks) {
      last = await apiCall("sendMessage", {
        chat_id: CHAT_ID,
        text: chunk,
        parse_mode: "Markdown",
      });
    }
    return last;
  } catch (err) {
    console.error("[telegram] sendMessage failed:", err.message);
  }
}

export async function sendPriceAlert({ symbol, price, targetPrice, direction, change, changePct, high, low }) {
  const icon = direction === "above" ? "🚨📈" : "🚨📉";
  const text =
    `${icon} *Price Alert: ${symbol}*\n` +
    `Target: ₹${targetPrice} (${direction})\n` +
    `Current: ₹${price.toFixed(2)}\n` +
    `Change: ${change >= 0 ? "+" : ""}${change.toFixed(2)} (${changePct >= 0 ? "+" : ""}${changePct.toFixed(2)}%)\n` +
    `High: ₹${high?.toFixed(2) ?? "N/A"}  Low: ₹${low?.toFixed(2) ?? "N/A"}\n\n` +
    `_Not financial advice._`;
  return sendMessage(text);
}

export async function sendPortfolioUpdate(portfolio) {
  const { positions, totalInvested, totalCurrent, totalPnl, totalPnlPct } = portfolio;
  const icon = totalPnl >= 0 ? "🟢" : "🔴";
  const lines = [
    `📊 *Portfolio P&L Update*\n`,
    ...positions.map((p) => {
      const pIcon = p.pnl >= 0 ? "🟢" : "🔴";
      return (
        `*${p.symbol}* (${p.qty} units @ ₹${p.buyPrice})\n` +
        `  LTP: ₹${p.quote?.price?.toFixed(2) ?? "N/A"}  ${pIcon} P&L: ₹${p.pnl.toFixed(2)} (${p.pnlPct.toFixed(2)}%)`
      );
    }),
    `\n*Total Invested:* ₹${totalInvested.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`,
    `*Current Value:* ₹${totalCurrent.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`,
    `*Net P&L:* ${icon} ₹${totalPnl.toFixed(2)} (${totalPnlPct.toFixed(2)}%)`,
    `\n_Not financial advice._`,
  ];
  return sendMessage(lines.join("\n"));
}

export async function sendPinnedMessage(text, messageId) {
  try {
    if (messageId) {
      return await apiCall("editMessageText", {
        chat_id: CHAT_ID,
        message_id: messageId,
        text,
        parse_mode: "Markdown",
      });
    }
    const msg = await sendMessage(text);
    if (msg?.message_id) {
      await apiCall("pinChatMessage", { chat_id: CHAT_ID, message_id: msg.message_id });
    }
    return msg;
  } catch (err) {
    console.error("[telegram] sendPinnedMessage failed:", err.message);
  }
}
