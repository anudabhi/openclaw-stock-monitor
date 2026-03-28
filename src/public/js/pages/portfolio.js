import { content, spin, inr, signedPct, sym, statBox, emptyState, mkTable, renderError } from '../utils.js';

export const title = 'Portfolio';

export async function load() {
  spin(true);
  try {
    const [data, brokerStatus] = await Promise.all([
      fetch('/api/portfolio').then(r => r.json()),
      fetch('/api/brokers/status').then(r => r.json()).catch(() => ({})),
    ]);
    render(data, brokerStatus);
  } catch {
    renderError('Failed to load portfolio.');
  } finally {
    spin(false);
  }
}

function render(p, brokerStatus) {
  const c = content();
  const empty = !p?.positions?.length;
  const upstoxConnected = brokerStatus?.upstox?.connected;

  c.innerHTML = `<div class="page-enter">
    <div class="card mb-4">
      <div class="flex items-center justify-between gap-3 mb-3">
        <div class="card-title mb-0">Add / Update Holding</div>
        ${upstoxConnected ? `
          <button id="sync-upstox" class="btn btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5 shrink-0">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"/>
            </svg>
            Sync from Upstox
          </button>` : ''}
      </div>
      ${addForm()}
    </div>
    <div id="sync-result"></div>
    ${empty ? emptyCard() : holdingsCard(p)}
  </div>`;

  c.querySelector('#holding-form').addEventListener('submit', onAddHolding);

  c.querySelectorAll('[data-remove]').forEach(btn =>
    btn.addEventListener('click', () => onRemove(btn.dataset.remove))
  );

  // Alert inline form toggles
  c.querySelectorAll('[data-alert-sym]').forEach(btn =>
    btn.addEventListener('click', () => toggleAlertRow(btn.dataset.alertSym))
  );
  c.querySelectorAll('[data-cancel-alert]').forEach(btn =>
    btn.addEventListener('click', () => toggleAlertRow(btn.dataset.cancelAlert, false))
  );

  // Direction toggle inside inline form
  c.querySelectorAll('.alert-dir').forEach(btn =>
    btn.addEventListener('click', () => setAlertDir(btn.dataset.sym, btn.dataset.dir))
  );

  // Set alert submit
  c.querySelectorAll('[data-set-alert]').forEach(btn =>
    btn.addEventListener('click', () => onSetAlert(btn.dataset.setAlert))
  );

  c.querySelector('#sync-upstox')?.addEventListener('click', onSyncUpstox);
}

function addForm() {
  return `<form id="holding-form">
    <div class="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
      <input id="h-sym"   class="inp" placeholder="Symbol  e.g. TCS.NS" required />
      <input id="h-qty"   class="inp" type="number" step="0.01" placeholder="Quantity" required />
      <input id="h-price" class="inp" type="number" step="0.01" placeholder="Buy price ₹" required />
      <button type="submit" class="btn btn-primary" id="h-submit">Add Holding</button>
    </div>
  </form>`;
}

function emptyCard() {
  return `<div class="card">${emptyState(
    'M20.25 14.15v4.25c0 1.094-.787 2.036-1.872 2.18-2.087.277-4.216.42-6.378.42s-4.291-.143-6.378-.42c-1.085-.144-1.872-1.086-1.872-2.18v-4.25m16.5 0a2.18 2.18 0 00.75-1.661V8.706c0-1.081-.768-2.015-1.837-2.175a48.114 48.114 0 00-3.413-.387m4.5 8.006c-.194.165-.42.295-.673.38A23.978 23.978 0 0112 15.75c-2.648 0-5.195-.429-7.577-1.22a2.016 2.016 0 01-.673-.38m0 0A2.18 2.18 0 013 12.489V8.706c0-1.081.768-2.015 1.837-2.175a48.111 48.111 0 013.413-.387m7.5 0V5.25A2.25 2.25 0 0013.5 3h-3a2.25 2.25 0 00-2.25 2.25v.894m7.5 0a48.667 48.667 0 00-7.5 0M12 12.75h.008v.008H12v-.008z',
    'No holdings yet. Add your first position above.'
  )}</div>`;
}

function holdingsCard(p) {
  const up = p.totalPnl >= 0, vc = up ? 'up' : 'down';

  const summary = `<div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
    ${statBox('Invested',     inr(p.totalInvested, 0))}
    ${statBox('Current Value',inr(p.totalCurrent, 0))}
    ${statBox('Net P&L',      (up?'+':'') + inr(Math.abs(p.totalPnl)), vc)}
    ${statBox('Return',       signedPct(p.totalPnlPct), vc)}
  </div>`;

  const rows = p.positions.map(pos => {
    const pu = pos.pnl >= 0, pc = pu ? 'up' : 'down';
    const ltp = pos.quote?.price ?? '';
    return `<tr>
      <td>
        <span class="font-semibold">${sym(pos.symbol)}</span>
        <br><span class="text-xs text-muted">${pos.symbol}</span>
      </td>
      <td class="r mono">${pos.qty}</td>
      <td class="r mono text-muted">${inr(pos.buyPrice)}</td>
      <td class="r mono font-semibold">${pos.quote ? inr(pos.quote.price) : '—'}</td>
      <td class="r mono text-muted">${inr(pos.invested, 0)}</td>
      <td class="r mono">${inr(pos.current, 0)}</td>
      <td class="r">
        <span class="${pc} font-medium mono">${pu?'+':''}${inr(Math.abs(pos.pnl))}</span>
        <br><span class="text-xs ${pc} opacity-70">${signedPct(pos.pnlPct)}</span>
      </td>
      <td class="r">
        <div class="flex items-center justify-end gap-1.5">
          <button class="btn btn-primary text-xs py-1 px-2" data-alert-sym="${pos.symbol}" data-alert-ltp="${ltp}">Alert</button>
          <button class="btn btn-danger text-xs py-1 px-2" data-remove="${pos.symbol}">Remove</button>
        </div>
      </td>
    </tr>
    <tr class="alert-form-row hidden" id="alert-row-${CSS.escape(pos.symbol)}">
      <td colspan="8" class="py-2 px-3">
        <div class="flex flex-wrap items-center gap-2 bg-[#0f1929] rounded-lg px-3 py-2.5 border border-border">
          <span class="text-xs text-muted font-medium shrink-0">${sym(pos.symbol)}</span>
          <input class="inp text-xs py-1.5 w-32" type="number" step="0.01"
            id="alert-price-${CSS.escape(pos.symbol)}"
            placeholder="Target ₹"
            value="${ltp}" />
          <div class="dir-group shrink-0">
            <button type="button" class="dir-btn on-above alert-dir" data-sym="${pos.symbol}" data-dir="above">▲ Above</button>
            <button type="button" class="dir-btn off alert-dir" data-sym="${pos.symbol}" data-dir="below">▼ Below</button>
          </div>
          <button class="btn btn-primary text-xs py-1.5 px-3 shrink-0" data-set-alert="${pos.symbol}">Set Alert</button>
          <button class="btn text-xs py-1.5 px-2 shrink-0 text-muted" data-cancel-alert="${pos.symbol}">Cancel</button>
        </div>
      </td>
    </tr>`;
  }).join('');

  const table = mkTable(
    [
      { label: 'Symbol' },
      { label: 'Qty',      right: true },
      { label: 'Buy Avg',  right: true },
      { label: 'LTP',      right: true },
      { label: 'Invested', right: true },
      { label: 'Value',    right: true },
      { label: 'P&L',      right: true },
      { label: '',         right: true },
    ],
    rows
  );

  return `<div class="card">
    <div class="card-title">Holdings</div>
    ${summary}
    ${table}
  </div>`;
}

async function onAddHolding(e) {
  e.preventDefault();
  const btn = document.getElementById('h-submit');
  btn.disabled = true; btn.textContent = 'Adding…';
  try {
    const res = await fetch('/api/portfolio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        symbol:   document.getElementById('h-sym').value.trim(),
        qty:      Number(document.getElementById('h-qty').value),
        buyPrice: Number(document.getElementById('h-price').value),
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      alert(err.error ?? 'Failed to add holding');
      return;
    }
    await load();
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Add Holding'; }
  }
}

async function onRemove(symbol) {
  if (!confirm(`Remove ${sym(symbol)} from portfolio?`)) return;
  await fetch('/api/portfolio/' + encodeURIComponent(symbol), { method: 'DELETE' });
  await load();
}

function toggleAlertRow(symbol, forceOpen) {
  const row = document.getElementById('alert-row-' + CSS.escape(symbol));
  if (!row) return;
  const open = forceOpen ?? row.classList.contains('hidden');
  row.classList.toggle('hidden', !open);
}

function setAlertDir(symbol, dir) {
  const row = document.getElementById('alert-row-' + CSS.escape(symbol));
  if (!row) return;
  row.querySelectorAll('.alert-dir').forEach(b => {
    const isThis = b.dataset.dir === dir;
    b.className = 'dir-btn ' + (isThis ? (dir === 'above' ? 'on-above' : 'on-below') : 'off');
  });
}

function getAlertDir(symbol) {
  const row = document.getElementById('alert-row-' + CSS.escape(symbol));
  const active = row?.querySelector('.alert-dir.on-above, .alert-dir.on-below');
  return active?.dataset.dir ?? 'above';
}

async function onSetAlert(symbol) {
  const priceEl = document.getElementById('alert-price-' + CSS.escape(symbol));
  const targetPrice = Number(priceEl?.value);
  const direction = getAlertDir(symbol);

  if (!targetPrice) { alert('Enter a target price'); return; }

  const btn = document.querySelector(`[data-set-alert="${symbol}"]`);
  if (btn) { btn.disabled = true; btn.textContent = 'Setting…'; }

  try {
    const res = await fetch('/api/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol, targetPrice, direction }),
    });
    if (!res.ok) {
      const err = await res.json();
      alert(err.error ?? 'Failed to set alert');
      return;
    }
    toggleAlertRow(symbol, false);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Set Alert'; }
  }
}

async function onSyncUpstox() {
  const btn = document.getElementById('sync-upstox');
  const resultEl = document.getElementById('sync-result');
  if (btn) { btn.disabled = true; btn.textContent = 'Syncing…'; }
  try {
    const res = await fetch('/api/portfolio/sync/upstox', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      if (resultEl) resultEl.innerHTML = `<div class="card mb-4 border border-rose-500/30 bg-rose-500/5 text-rose-400 text-sm px-4 py-3">${data.error}</div>`;
      return;
    }
    if (resultEl) resultEl.innerHTML = `<div class="card mb-4 border border-emerald-500/30 bg-emerald-500/5 text-emerald-400 text-sm px-4 py-3">
      Synced ${data.synced} holding${data.synced !== 1 ? 's' : ''} from Upstox.
    </div>`;
    await load();
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Sync from Upstox'; }
  }
}
