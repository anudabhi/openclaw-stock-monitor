import { content, spin, inr, sym, emptyState, renderError } from '../utils.js';

export const title = 'Price Alerts';

let direction = 'above';

export async function load() {
  spin(true);
  try {
    const [alerts, history] = await Promise.all([
      fetch('/api/alerts').then(r => r.json()),
      fetch('/api/alerts/history').then(r => r.json()),
    ]);
    render(alerts, history);
  } catch {
    renderError('Failed to load alerts.');
  } finally {
    spin(false);
  }
}

function render(alerts, history) {
  const c = content();

  c.innerHTML = `<div class="page-enter max-w-2xl">

    <div class="card mb-4">
      <div class="card-title">New Alert</div>
      ${alertForm()}
    </div>

    <div class="card mb-4">
      <div class="card-title">
        Active Alerts
        <span class="badge badge-gray">${alerts.length}</span>
      </div>
      ${alerts.length
        ? activeTable(alerts)
        : emptyState(
            'M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0',
            'No active alerts. Set one above.'
          )
      }
    </div>

    <div class="card">
      <div class="card-title">
        Sent Alerts
        <span class="badge badge-gray">${history.length}</span>
      </div>
      ${history.length
        ? historyTable(history)
        : emptyState(
            'M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
            'No alerts have fired yet.'
          )
      }
    </div>

  </div>`;

  // Direction toggle
  direction = 'above';
  syncDirButtons();
  c.querySelector('#dir-above').addEventListener('click', () => setDir('above'));
  c.querySelector('#dir-below').addEventListener('click', () => setDir('below'));

  // Form submit
  c.querySelector('#alert-form').addEventListener('submit', onSubmit);

  // Remove buttons (active alerts only)
  c.querySelectorAll('[data-delete]').forEach(btn => {
    btn.addEventListener('click', () => onDelete(btn.dataset.delete));
  });
}

function alertForm() {
  return `<form id="alert-form">
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-3">
      <input id="al-sym"   class="inp" placeholder="Symbol  e.g. RELIANCE" required />
      <input id="al-price" class="inp" type="number" step="0.01" placeholder="Target price ₹" required />
      <div class="dir-group">
        <button type="button" id="dir-above" class="dir-btn">▲ Above</button>
        <button type="button" id="dir-below" class="dir-btn">▼ Below</button>
      </div>
    </div>
    <div class="flex justify-end">
      <button type="submit" id="al-submit" class="btn btn-primary">Set Alert</button>
    </div>
  </form>`;
}

function activeTable(alerts) {
  const rows = alerts.map(a => {
    const up = a.direction === 'above';
    const bc = up ? 'badge-green' : 'badge-red';
    const arrow = up ? '▲' : '▼';
    return `<tr>
      <td>
        <span class="font-semibold">${sym(a.symbol)}</span>
        <br><span class="text-xs text-muted">${a.symbol}</span>
      </td>
      <td class="r mono font-semibold">${inr(a.targetPrice)}</td>
      <td class="r"><span class="badge ${bc}">${arrow} ${a.direction.toUpperCase()}</span></td>
      <td class="r"><button class="btn btn-danger" data-delete="${a.id}">Remove</button></td>
    </tr>`;
  }).join('');

  return `<div class="overflow-x-auto">
    <table class="tbl">
      <thead><tr>
        <th>Symbol</th><th class="r">Target</th><th class="r">Direction</th><th></th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

function historyTable(history) {
  const rows = history.map(a => {
    const up = a.direction === 'above';
    const arrow = up ? '▲' : '▼';
    const firedDate = a.firedAt
      ? new Date(a.firedAt * 1000).toLocaleString('en-IN', {
          day: '2-digit', month: 'short', year: 'numeric',
          hour: '2-digit', minute: '2-digit', hour12: false,
          timeZone: 'Asia/Kolkata',
        }) + ' IST'
      : '—';

    return `<tr>
      <td>
        <span class="font-semibold">${sym(a.symbol)}</span>
        <br><span class="text-xs text-muted">${a.symbol}</span>
      </td>
      <td class="r mono">${inr(a.targetPrice)}</td>
      <td class="r">
        <span class="badge ${up ? 'badge-green' : 'badge-red'} opacity-60">
          ${arrow} ${a.direction.toUpperCase()}
        </span>
      </td>
      <td class="r">
        <span class="flex items-center justify-end gap-1 text-xs text-muted">
          <svg class="w-3 h-3 text-emerald-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
          ${firedDate}
        </span>
      </td>
    </tr>`;
  }).join('');

  return `<div class="overflow-x-auto">
    <table class="tbl">
      <thead><tr>
        <th>Symbol</th><th class="r">Target</th><th class="r">Direction</th><th class="r">Sent At</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

function setDir(dir) {
  direction = dir;
  syncDirButtons();
}

function syncDirButtons() {
  const ab = document.getElementById('dir-above');
  const bl = document.getElementById('dir-below');
  if (!ab || !bl) return;
  ab.className = 'dir-btn ' + (direction === 'above' ? 'on-above' : 'off');
  bl.className = 'dir-btn ' + (direction === 'below' ? 'on-below' : 'off');
}

async function onSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('al-submit');
  btn.disabled = true; btn.textContent = 'Setting…';
  try {
    const res = await fetch('/api/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        symbol:      document.getElementById('al-sym').value.trim(),
        targetPrice: Number(document.getElementById('al-price').value),
        direction,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      alert(err.error ?? 'Failed to set alert');
      return;
    }
    await load();
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Set Alert'; }
  }
}

async function onDelete(id) {
  await fetch('/api/alerts/' + id, { method: 'DELETE' });
  await load();
}
