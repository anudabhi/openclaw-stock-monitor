import { Router } from 'express';
import { getState, startSimulation, clearSimData } from '../services/strategy.js';

const router = Router();

router.get('/', (req, res) => {
  res.json(getState());
});

/** Run a scripted synthetic OI scenario through the live pipeline (testing only) */
router.post('/simulate', (req, res) => {
  try {
    startSimulation();
    res.json({ started: true });
  } catch (err) {
    res.status(409).json({ error: err.message });
  }
});

/** Wipe synthetic trades/signals, leaving real history untouched */
router.delete('/simulate', (req, res) => {
  clearSimData();
  res.json({ ok: true });
});

export default router;
