import { getDb } from './client.js';

export function listHoldings() {
  return getDb()
    .prepare('SELECT symbol, qty, buy_price as buyPrice FROM portfolio')
    .all();
}

export function upsertHolding(symbol, qty, buyPrice) {
  const normalized = symbol.includes('.') ? symbol : `${symbol}.NS`;
  qty = Number(qty);
  buyPrice = Number(buyPrice);

  const existing = getDb()
    .prepare('SELECT qty, buy_price FROM portfolio WHERE symbol = ?')
    .get(normalized);

  if (existing) {
    const totalQty = existing.qty + qty;
    const avgPrice = (existing.qty * existing.buy_price + qty * buyPrice) / totalQty;
    getDb()
      .prepare('UPDATE portfolio SET qty = ?, buy_price = ?, updated_at = unixepoch() WHERE symbol = ?')
      .run(totalQty, avgPrice, normalized);
    return { symbol: normalized, qty: totalQty, buyPrice: avgPrice };
  }

  getDb()
    .prepare('INSERT INTO portfolio (symbol, qty, buy_price) VALUES (?, ?, ?)')
    .run(normalized, qty, buyPrice);
  return { symbol: normalized, qty, buyPrice };
}

export function removeHolding(symbol) {
  const normalized = symbol.includes('.') ? symbol : `${symbol}.NS`;
  const result = getDb().prepare('DELETE FROM portfolio WHERE symbol = ?').run(normalized);
  return result.changes > 0;
}
