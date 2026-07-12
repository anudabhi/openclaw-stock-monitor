import { getDb } from './client.js';

const SIGNAL_RETENTION_SEC = 24 * 60 * 60; // keep 24h of signal log

/** Batch-insert one poll tick's worth of non-neutral strike classifications */
export function insertSignals(rows) {
  if (!rows.length) return;
  const stmt = getDb().prepare(`
    INSERT INTO oi_signals (expiry, strike, option_type, buildup, oi, oi_chg, ltp, price_chg, source)
    VALUES (@expiry, @strike, @optionType, @buildup, @oi, @oiChg, @ltp, @priceChg, @source)
  `);
  const insertMany = getDb().transaction((items) => {
    for (const row of items) stmt.run(row);
  });
  insertMany(rows);
}

export function pruneSignals() {
  const cutoff = Math.floor(Date.now() / 1000) - SIGNAL_RETENTION_SEC;
  getDb().prepare('DELETE FROM oi_signals WHERE created_at < ?').run(cutoff);
}

export function listRecentSignals(limit = 50) {
  return getDb()
    .prepare(`
      SELECT expiry, strike, option_type as optionType, buildup, oi, oi_chg as oiChg,
             ltp, price_chg as priceChg, created_at as createdAt
      FROM oi_signals ORDER BY created_at DESC, id DESC LIMIT ?
    `)
    .all(limit);
}

// ── Paper trades ────────────────────────────────────────────────────────────
const TRADE_COLS = `
  id, expiry, strike, option_type as optionType, signal, qty,
  entry_price as entryPrice, entry_time as entryTime,
  exit_price as exitPrice, exit_time as exitTime, exit_reason as exitReason,
  pnl, status, source
`;

export function getOpenTrade() {
  return getDb().prepare(`SELECT ${TRADE_COLS} FROM paper_trades WHERE status = 'OPEN' LIMIT 1`).get();
}

export function openPaperTrade({ expiry, strike, optionType, signal, qty, entryPrice, source = 'LIVE' }) {
  const now = Math.floor(Date.now() / 1000);
  const info = getDb()
    .prepare(`
      INSERT INTO paper_trades (expiry, strike, option_type, signal, qty, entry_price, entry_time, status, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)
    `)
    .run(expiry, strike, optionType, signal, qty, entryPrice, now, source);
  return getDb().prepare(`SELECT ${TRADE_COLS} FROM paper_trades WHERE id = ?`).get(info.lastInsertRowid);
}

export function closePaperTrade(id, { exitPrice, exitReason, pnl }) {
  const now = Math.floor(Date.now() / 1000);
  getDb()
    .prepare(`
      UPDATE paper_trades
      SET exit_price = ?, exit_time = ?, exit_reason = ?, pnl = ?, status = 'CLOSED'
      WHERE id = ?
    `)
    .run(exitPrice, now, exitReason, pnl, id);
  return getDb().prepare(`SELECT ${TRADE_COLS} FROM paper_trades WHERE id = ?`).get(id);
}

export function listClosedTrades(limit = 50) {
  return getDb()
    .prepare(`SELECT ${TRADE_COLS} FROM paper_trades WHERE status = 'CLOSED' ORDER BY exit_time DESC LIMIT ?`)
    .all(limit);
}

export function getTradeStats() {
  const row = getDb()
    .prepare(`
      SELECT COUNT(*) as total,
             COALESCE(SUM(CASE WHEN pnl > 0 THEN 1 ELSE 0 END), 0) as wins,
             COALESCE(SUM(CASE WHEN pnl <= 0 THEN 1 ELSE 0 END), 0) as losses,
             COALESCE(SUM(pnl), 0) as totalPnl
      FROM paper_trades WHERE status = 'CLOSED'
    `)
    .get();
  const winRate = row.total > 0 ? (row.wins / row.total) * 100 : 0;
  return { ...row, winRate: +winRate.toFixed(1) };
}

/** Wipe synthetic test data, leaving real LIVE history untouched */
export function resetSimData() {
  getDb().prepare(`DELETE FROM oi_signals WHERE source = 'SIM'`).run();
  getDb().prepare(`DELETE FROM paper_trades WHERE source = 'SIM'`).run();
}