import { Router } from 'express';
import { listAlerts, listFiredAlerts, createAlert, deleteAlert } from '../db/alerts.js';

const router = Router();

/** GET /api/alerts */
router.get('/', (req, res) => {
  res.json(listAlerts());
});

/** POST /api/alerts — body: { symbol, targetPrice, direction } */
router.post('/', (req, res) => {
  const { symbol, targetPrice, direction } = req.body ?? {};
  if (!symbol || targetPrice == null || !['above', 'below'].includes(direction)) {
    return res.status(400).json({ error: 'symbol, targetPrice, and direction (above|below) are required' });
  }
  const id = createAlert(symbol, targetPrice, direction);
  res.status(201).json({ id });
});

/** GET /api/alerts/history — fired alerts */
router.get('/history', (req, res) => {
  res.json(listFiredAlerts());
});

/** DELETE /api/alerts/:id */
router.delete('/:id', (req, res) => {
  deleteAlert(req.params.id);
  res.json({ ok: true });
});

export default router;
