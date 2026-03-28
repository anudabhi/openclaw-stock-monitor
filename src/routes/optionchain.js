import { Router } from 'express';
import { fetchOptionChain, parseOptionChain } from '../services/nse.js';

const router = Router();

router.get('/:symbol', async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase();
    const expiry = req.query.expiry ?? null;
    const raw = await fetchOptionChain(symbol, expiry);
    const data = parseOptionChain(raw, expiry);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

export default router;
