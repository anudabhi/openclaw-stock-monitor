import { getDb } from './client.js';

export function getToken(broker) {
  return getDb().prepare('SELECT * FROM broker_tokens WHERE broker = ?').get(broker) ?? null;
}

export function saveToken(broker, accessToken) {
  getDb().prepare(
    'INSERT INTO broker_tokens (broker, access_token) VALUES (?, ?) ON CONFLICT(broker) DO UPDATE SET access_token = excluded.access_token, created_at = unixepoch()'
  ).run(broker, accessToken);
}

export function deleteToken(broker) {
  getDb().prepare('DELETE FROM broker_tokens WHERE broker = ?').run(broker);
}
