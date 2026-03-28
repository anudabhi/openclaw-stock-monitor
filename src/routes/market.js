import { Router } from 'express';
import {
  fetchIndices,
  fetchGainersLosers,
  fetchQuote,
  isMarketOpen,
  nowIST,
} from '../services/market.js';

const router = Router();

/** GET /api/market — indices + top movers + status */
router.get('/', async (req, res) => {
  const [indices, { gainers, losers }] = await Promise.all([
    fetchIndices(),
    fetchGainersLosers(),
  ]);
  res.json({
    marketOpen: isMarketOpen(),
    timestamp: nowIST().toLocaleTimeString('en-IN', {
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }),
    indices,
    gainers,
    losers,
  });
});

/** GET /api/market/quote/:symbol — single live quote */
router.get('/quote/:symbol', async (req, res) => {
  const quote = await fetchQuote(req.params.symbol);
  if (!quote) return res.status(404).json({ error: 'Symbol not found or no data' });
  res.json(quote);
});

export default router;
