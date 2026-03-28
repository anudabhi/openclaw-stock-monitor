import { content, spin, renderError } from '../utils.js';

export const title = 'Broker Integrations';

const BROKERS = [
  {
    id: 'upstox',
    name: 'Upstox',
    color: '#7c3aed',
    desc: 'Upstox API v2. OAuth2 login — connects holdings, positions, orders, and live quotes.',
    env: ['UPSTOX_API_KEY', 'UPSTOX_API_SECRET', 'UPSTOX_REDIRECT_URI'],
  },
  {
    id: 'zerodha',
    name: 'Zerodha Kite',
    color: '#4f46e5',
    desc: 'KiteConnect API v3. Full support for holdings, positions, live quotes, and order placement.',
    env: ['ZERODHA_API_KEY', 'ZERODHA_ACCESS_TOKEN'],
  },
  {
    id: 'angel',
    name: 'Angel One',
    color: '#0284c7',
    desc: 'SmartAPI by Angel One. TOTP-based auth, WebSocket streaming quotes, basket orders.',
    env: ['ANGEL_API_KEY', 'ANGEL_CLIENT_ID', 'ANGEL_PIN', 'ANGEL_TOTP'],
  },
  {
    id: 'dhan',
    name: 'Dhan',
    color: '#059669',
    desc: 'DhanHQ API. Live market feed, intraday & delivery positions, basket order support.',
    env: ['DHAN_CLIENT_ID', 'DHAN_ACCESS_TOKEN'],
  },
];

export async function load() {
  spin(true);
  // Check for OAuth redirect params
  const params = new URLSearchParams(location.search);
  const connected = params.get('connected');
  const oauthError = params.get('error');
  if (connected || oauthError) {
    history.replaceState(null, '', '/brokers');
  }

  let status = {};
  try {
    status = await fetch('/api/brokers/status').then(r => r.json());
  } catch { /* ignore, show defaults */ }
  finally { spin(false); }

  render(status, oauthError);
}

export function cleanup() {}

function render(status, oauthError) {
  const c = content();
  c.innerHTML = `<div class="page-enter">
    ${oauthError ? `<div class="card mb-4 border border-rose-500/30 bg-rose-500/5 text-rose-400 text-sm px-4 py-3">OAuth error: ${oauthError}</div>` : ''}
    ${status?.upstox?.connected ? `<div class="card mb-4 border border-emerald-500/30 bg-emerald-500/5 text-emerald-400 text-sm px-4 py-3">Upstox connected successfully.</div>` : ''}
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      ${BROKERS.map(b => brokerCard(b, status[b.id])).join('')}
    </div>
  </div>`;

  // Disconnect button
  c.querySelector('#upstox-disconnect')?.addEventListener('click', async () => {
    await fetch('/api/brokers/upstox', { method: 'DELETE' });
    load();
  });
}

function brokerCard(b, st) {
  const isUpstox = b.id === 'upstox';
  const connected = st?.connected;
  const configured = st?.configured;

  let badge, action;

  if (isUpstox) {
    if (connected) {
      badge  = '<span class="badge badge-green">Connected</span>';
      action = `<div class="flex items-center gap-2 mt-4">
        <a href="/api/brokers/upstox/holdings" target="_blank" class="btn btn-primary text-xs py-1.5 px-3">Holdings</a>
        <a href="/api/brokers/upstox/positions" target="_blank" class="btn btn-primary text-xs py-1.5 px-3">Positions</a>
        <a href="/api/brokers/upstox/orders" target="_blank" class="btn btn-primary text-xs py-1.5 px-3">Orders</a>
        <button id="upstox-disconnect" class="btn btn-danger text-xs py-1.5 px-3 ml-auto">Disconnect</button>
      </div>`;
    } else if (configured) {
      badge  = '<span class="badge badge-gray">Not Connected</span>';
      action = `<div class="mt-4">
        <a href="/api/brokers/upstox/login" class="btn btn-primary text-sm w-full text-center block py-2">
          Connect with Upstox
        </a>
      </div>`;
    } else {
      badge  = '<span class="badge badge-gray">Not Configured</span>';
      action = `<p class="text-xs text-muted mt-4">Set <code class="code">UPSTOX_API_KEY</code> and <code class="code">UPSTOX_API_SECRET</code> in <code class="code">.env</code> to enable.</p>`;
    }
  } else {
    badge  = '<span class="badge badge-gray">Planned</span>';
    action = '';
  }

  const envBadges = b.env.map(e =>
    `<span class="inline-block bg-[#0f1623] border border-[#1e2d45] text-slate-400 text-[11px] px-2 py-0.5 rounded mr-1 mb-1 font-mono">${e}</span>`
  ).join('');

  return `<div class="card broker-card" style="--accent:${b.color}">
    <div class="flex items-start justify-between gap-3 mb-3">
      <div class="flex items-center gap-3">
        <div class="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm shrink-0"
             style="background:${b.color}22; color:${b.color}">
          ${b.name[0]}
        </div>
        <div>
          <h3 class="font-semibold text-slate-100 text-[14px]">${b.name}</h3>
          <p class="text-xs text-muted">src/services/broker/${b.id}.js</p>
        </div>
      </div>
      ${badge}
    </div>

    <p class="text-sm text-muted leading-relaxed">${b.desc}</p>

    <div class="divider"></div>

    <div class="text-xs">
      <span class="text-[#2a4060] font-medium uppercase tracking-wider text-[10px]">.env vars</span>
      <div class="mt-1.5">${envBadges}</div>
    </div>

    ${action}
  </div>`;
}
