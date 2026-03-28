import { getDb } from './client.js';

const COLS = 'id, symbol, target_price as targetPrice, direction, created_at as createdAt, fired_at as firedAt';

/** Active (unfired) alerts only */
export function listAlerts() {
  return getDb()
    .prepare(`SELECT ${COLS} FROM alerts WHERE fired_at IS NULL ORDER BY created_at DESC`)
    .all();
}

/** Alerts that have already fired — history */
export function listFiredAlerts() {
  return getDb()
    .prepare(`SELECT ${COLS} FROM alerts WHERE fired_at IS NOT NULL ORDER BY fired_at DESC LIMIT 50`)
    .all();
}

export function createAlert(symbol, targetPrice, direction) {
  const id = Date.now().toString();
  const normalized = symbol.includes('.') ? symbol : `${symbol}.NS`;
  getDb()
    .prepare('INSERT INTO alerts (id, symbol, target_price, direction) VALUES (?, ?, ?, ?)')
    .run(id, normalized, Number(targetPrice), direction);
  return id;
}

export function deleteAlert(id) {
  getDb().prepare('DELETE FROM alerts WHERE id = ?').run(id);
}

/** Mark alerts as sent — sets fired_at instead of deleting */
export function markAlertsFired(ids) {
  const now = Math.floor(Date.now() / 1000);
  const stmt = getDb().prepare('UPDATE alerts SET fired_at = ? WHERE id = ?');
  for (const id of ids) stmt.run(now, id);
}
