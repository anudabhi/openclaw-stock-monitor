import { Router } from 'express';
import { UpstoxAdapter } from '../services/broker/upstox.js';
import { getToken, saveToken, deleteToken } from '../db/brokers.js';

const router = Router();

// ── Upstox adapter singleton (shared with app.js via module cache) ─────────
let _upstox = null;

export function getUpstoxAdapter() {
  if (!_upstox && process.env.UPSTOX_API_KEY) {
    _upstox = new UpstoxAdapter({
      apiKey:      process.env.UPSTOX_API_KEY,
      apiSecret:   process.env.UPSTOX_API_SECRET,
      redirectUri: process.env.UPSTOX_REDIRECT_URI ?? 'http://localhost:3001/auth/upstox/callback',
    });
    const saved = getToken('upstox');
    if (saved) _upstox.setToken(saved.access_token);
  }
  return _upstox;
}

function ensureUpstox(req, res, next) {
  if (!process.env.UPSTOX_API_KEY) {
    return res.status(503).json({ error: 'UPSTOX_API_KEY not set in .env' });
  }
  if (!_upstox) {
    _upstox = new UpstoxAdapter({
      apiKey:      process.env.UPSTOX_API_KEY,
      apiSecret:   process.env.UPSTOX_API_SECRET,
      redirectUri: process.env.UPSTOX_REDIRECT_URI ?? 'http://localhost:3001/auth/upstox/callback',
    });
    // Restore saved token
    const saved = getToken('upstox');
    if (saved) _upstox.setToken(saved.access_token);
  }
  next();
}

// ── Status ─────────────────────────────────────────────────────────────────
router.get('/status', (req, res) => {
  const upstoxConfigured = !!process.env.UPSTOX_API_KEY;
  const upstoxToken = getToken('upstox');
  res.json({
    upstox: {
      configured: upstoxConfigured,
      connected:  !!upstoxToken,
      connectedAt: upstoxToken?.created_at ?? null,
    },
  });
});

// ── OAuth flow ─────────────────────────────────────────────────────────────
router.get('/upstox/login', ensureUpstox, (req, res) => {
  res.redirect(_upstox.getAuthUrl());
});

router.get('/upstox/callback', ensureUpstox, async (req, res) => {
  const { code, error } = req.query;
  console.log('[upstox callback] full query:', JSON.stringify(req.query));
  console.log('[upstox callback] full url:', req.url);
  if (error || !code) {
    return res.redirect('/brokers?error=' + encodeURIComponent(error ?? 'No code returned'));
  }
  try {
    const token = await _upstox.exchangeCode(code);
    console.log('[upstox callback] token received:', !!token, typeof token, token ? String(token).slice(0, 20) + '…' : null);
    if (!token) throw new Error('No access_token in Upstox response');
    saveToken('upstox', token);
    console.log('[upstox callback] token saved to DB');
    res.redirect('/brokers?connected=1');
  } catch (err) {
    console.error('[upstox callback] error:', err.message);
    res.redirect('/brokers?error=' + encodeURIComponent(err.message));
  }
});

router.delete('/upstox', (req, res) => {
  deleteToken('upstox');
  if (_upstox) _upstox.setToken(null);
  res.json({ ok: true });
});

// ── Data endpoints (require connected token) ──────────────────────────────
function requireConnected(req, res, next) {
  ensureUpstox(req, res, () => {
    if (!_upstox?.isConnected()) {
      return res.status(401).json({ error: 'Upstox not connected. Please log in.' });
    }
    next();
  });
}

router.get('/upstox/profile', requireConnected, async (req, res) => {
  try { res.json(await _upstox.getProfile()); }
  catch (e) { res.status(502).json({ error: e.message }); }
});

router.get('/upstox/funds', requireConnected, async (req, res) => {
  try { res.json(await _upstox.getFunds()); }
  catch (e) { res.status(502).json({ error: e.message }); }
});

router.get('/upstox/holdings', requireConnected, async (req, res) => {
  try { res.json(await _upstox.getHoldings()); }
  catch (e) { res.status(502).json({ error: e.message }); }
});

router.get('/upstox/positions', requireConnected, async (req, res) => {
  try { res.json(await _upstox.getPositions()); }
  catch (e) { res.status(502).json({ error: e.message }); }
});

router.get('/upstox/orders', requireConnected, async (req, res) => {
  try { res.json(await _upstox.getOrders()); }
  catch (e) { res.status(502).json({ error: e.message }); }
});

export default router;
