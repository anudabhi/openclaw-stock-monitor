import express from 'express';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import marketRouter from './routes/market.js';
import alertsRouter from './routes/alerts.js';
import portfolioRouter from './routes/portfolio.js';
import optionchainRouter from './routes/optionchain.js';
import brokersRouter from './routes/brokers.js';
import strategyRouter from './routes/strategy.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(express.json());
app.use(express.static(join(__dirname, 'public')));

app.use('/api/market', marketRouter);
app.use('/api/alerts', alertsRouter);
app.use('/api/portfolio', portfolioRouter);
app.use('/api/optionchain', optionchainRouter);
app.use('/api/brokers', brokersRouter);
app.use('/api/strategy', strategyRouter);

// Upstox OAuth callback (must match redirect URI registered in Upstox developer portal)
app.get('/auth/upstox/callback', (req, res, next) => {
  const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  req.url = '/upstox/callback' + qs;
  brokersRouter(req, res, next);
});

// Catch-all: serve index.html for any unknown route (SPA fallback)
app.get('/{*path}', (req, res) => {
  res.sendFile(join(__dirname, 'public', 'index.html'));
});

export default app;
