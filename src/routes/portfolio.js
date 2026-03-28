import { Router } from 'express';
import { listHoldings, upsertHolding, removeHolding } from '../db/portfolio.js';
import { calculatePortfolio } from '../services/market.js';
import { getUpstoxAdapter } from './brokers.js';

const router = Router();

/** GET /api/portfolio — all holdings with live P&L */
router.get('/', async (req, res) => {
  const holdings = listHoldings();
  if (holdings.length === 0) return res.json({ positions: [], totalInvested: 0, totalCurrent: 0, totalPnl: 0, totalPnlPct: 0 });
  const data = await calculatePortfolio(holdings);
  res.json(data);
});

/** POST /api/portfolio — body: { symbol, qty, buyPrice } */
router.post('/', (req, res) => {
  const { symbol, qty, buyPrice } = req.body ?? {};
  if (!symbol || qty == null || buyPrice == null) {
    return res.status(400).json({ error: 'symbol, qty, and buyPrice are required' });
  }
  const holding = upsertHolding(symbol, qty, buyPrice);
  res.status(201).json(holding);
});

/** POST /api/portfolio/sync/upstox — import holdings from connected Upstox account */
router.post('/sync/upstox', async (req, res) => {
  const upstox = getUpstoxAdapter();
  if (!upstox?.isConnected()) {
    return res.status(401).json({ error: 'Upstox not connected. Please connect on the Brokers page.' });
  }
  try {
    const holdings = await upstox.getHoldings();
    if (!holdings.length) return res.json({ synced: 0, holdings: [] });

    const synced = [];
    for (const h of holdings) {
      if (!h.qty || !h.avgPrice) continue;
      // Map exchange to Yahoo Finance suffix
      const suffix = h.exchange === 'BSE' ? '.BO' : '.NS';
      const symbol = h.symbol + suffix;
      upsertHolding(symbol, h.qty, h.avgPrice);
      synced.push(symbol);
    }
    res.json({ synced: synced.length, holdings: synced });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

/** DELETE /api/portfolio/:symbol */
router.delete('/:symbol', (req, res) => {
  const removed = removeHolding(req.params.symbol);
  if (!removed) return res.status(404).json({ error: 'Holding not found' });
  res.json({ ok: true });
});

export default router;
