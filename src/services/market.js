// Thin re-export — keeps a single source of truth in stock-data.js
// Routes and other src/ modules import from here; skills import directly.
export {
  fetchQuote,
  fetchMultipleQuotes,
  fetchIndices,
  fetchGainersLosers,
  fetchMarketBreadth,
  calculatePortfolio,
  isMarketOpen,
  nowIST,
  formatCurrency,
  formatChange,
} from '../../skills/stock-monitor/stock-data.js';
