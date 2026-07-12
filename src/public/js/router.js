import * as market      from './pages/market.js';
import * as portfolio   from './pages/portfolio.js';
import * as alerts      from './pages/alerts.js';
import * as brokers     from './pages/brokers.js';
import * as optionchain from './pages/optionchain.js';
import * as strategy    from './pages/strategy.js';
import { spin, setCountdown } from './utils.js';

// ── Route map ─────────────────────────────────────────────────────────────
const ROUTES = {
  '/':             market,
  '/portfolio':    portfolio,
  '/alerts':       alerts,
  '/brokers':      brokers,
  '/optionchain':  optionchain,
  '/strategy':     strategy,
};

// ── State ─────────────────────────────────────────────────────────────────
let currentPath = null;
let currentPage = null;

// ── Navigate ──────────────────────────────────────────────────────────────
export function navigate(path, push = true) {
  const route = ROUTES[path] ?? ROUTES['/'];
  if (path === currentPath) return;
  currentPath = path;

  if (push) history.pushState(null, '', path);

  // Cleanup previous page (timers, etc.)
  currentPage?.cleanup?.();
  setCountdown('');

  currentPage = route;

  // Update nav highlight
  document.querySelectorAll('[data-route]').forEach(el => {
    el.classList.toggle('active', el.dataset.route === path);
  });

  // Update page title in header
  const titleEl = document.getElementById('page-title');
  if (titleEl) titleEl.textContent = route.title ?? '';

  // Load the page
  spin(false);
  route.load();
}

// ── Browser back/forward ──────────────────────────────────────────────────
window.addEventListener('popstate', () => {
  navigate(location.pathname, false);
});

// ── Intercept nav link clicks ─────────────────────────────────────────────
function handleNavClick(e) {
  const el = e.currentTarget;
  navigate(el.dataset.route);
}

document.querySelectorAll('[data-route]').forEach(el => {
  el.addEventListener('click', handleNavClick);
});

// ── Expose globally (if needed from inline HTML) ──────────────────────────
window.navigate = navigate;

// ── Boot ──────────────────────────────────────────────────────────────────
navigate(location.pathname, false);
