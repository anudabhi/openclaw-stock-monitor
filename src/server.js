import app from './app.js';
import { startStrategyPoller } from './services/strategy.js';

const PORT = process.env.DASHBOARD_PORT ?? 3001;

app.listen(PORT, () => {
  console.log(`OpenClaw Dashboard → http://localhost:${PORT}`);
  startStrategyPoller();
});
