import { content, spin, renderError } from '../utils.js';

export const title = 'Option Chain';

const INDEX_SYMBOLS = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'SENSEX'];
let _currentSymbol = 'NIFTY';
let _currentExpiry = null;
let _expiryDates = [];

export async function load() {
  const c = content();
  c.innerHTML = renderShell();
  bindControls();
  await fetchAndRender();
}

export function cleanup() {}

// ── Shell (controls + placeholders) ──────────────────────────────────────────
function renderShell() {
  const symBtns = INDEX_SYMBOLS.map(s =>
    `<button class="oc-sym-btn${s === _currentSymbol ? ' active' : ''}" data-sym="${s}">${s}</button>`
  ).join('');

  return `<div class="page-enter">

    <!-- Controls row -->
    <div class="flex flex-wrap items-center gap-3 mb-5">
      <div class="flex flex-wrap gap-1.5" id="sym-btns">
        ${symBtns}
      </div>
      <select id="expiry-select" class="inp ml-auto text-xs py-1.5 px-3 w-auto">
        <option value="">Loading…</option>
      </select>
    </div>

    <!-- Stat boxes -->
    <div id="oc-stats" class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5"></div>

    <!-- Chain table -->
    <div id="oc-table" class="card overflow-x-auto">
      <div class="text-center text-muted py-10 text-sm">Select a symbol to load the chain…</div>
    </div>

  </div>`;
}

// ── Bind controls ─────────────────────────────────────────────────────────────
function bindControls() {
  document.getElementById('sym-btns').addEventListener('click', e => {
    const btn = e.target.closest('[data-sym]');
    if (!btn) return;
    _currentSymbol = btn.dataset.sym;
    _currentExpiry = null;
    document.querySelectorAll('.oc-sym-btn').forEach(b => b.classList.toggle('active', b.dataset.sym === _currentSymbol));
    fetchAndRender();
  });

  document.getElementById('expiry-select').addEventListener('change', e => {
    _currentExpiry = e.target.value || null;
    fetchAndRender();
  });
}

// ── Fetch + render ────────────────────────────────────────────────────────────
async function fetchAndRender() {
  spin(true);
  try {
    const qs = _currentExpiry ? `?expiry=${encodeURIComponent(_currentExpiry)}` : '';
    const data = await fetch(`/api/optionchain/${_currentSymbol}${qs}`).then(r => {
      if (!r.ok) return r.json().then(e => Promise.reject(new Error(e.error ?? r.statusText)));
      return r.json();
    });

    _expiryDates = data.expiryDates ?? [];
    _currentExpiry = data.expiry;

    updateExpirySelect();
    renderStats(data);
    renderTable(data);
  } catch (err) {
    renderError(err.message ?? 'Failed to load option chain.');
  } finally {
    spin(false);
  }
}

function updateExpirySelect() {
  const sel = document.getElementById('expiry-select');
  if (!sel) return;
  sel.innerHTML = _expiryDates.map(d =>
    `<option value="${d}"${d === _currentExpiry ? ' selected' : ''}>${d}</option>`
  ).join('');
}

// ── Stat boxes ─────────────────────────────────────────────────────────────────
function renderStats(data) {
  const el = document.getElementById('oc-stats');
  if (!el) return;

  const pcrColor = data.pcr >= 1.2 ? 'text-emerald-400' :
                   data.pcr <= 0.8 ? 'text-rose-400' : 'text-amber-400';
  const pcrLabel = data.pcr >= 1.2 ? 'Bullish' : data.pcr <= 0.8 ? 'Bearish' : 'Neutral';

  el.innerHTML = [
    statBox('Underlying', `₹${data.underlying.toLocaleString('en-IN')}`, ''),
    statBox('ATM Strike', `₹${data.atm.toLocaleString('en-IN')}`, ''),
    statBox('PCR', data.pcr.toFixed(2), `<span class="${pcrColor} text-xs">${pcrLabel}</span>`),
    statBox('Max Pain', `₹${data.maxPain.toLocaleString('en-IN')}`, ''),
  ].join('');
}

function statBox(label, value, extra) {
  return `<div class="card py-3 px-4">
    <div class="text-[11px] text-muted mb-1">${label}</div>
    <div class="text-lg font-bold text-slate-100 mono">${value}</div>
    ${extra ? `<div class="mt-0.5">${extra}</div>` : ''}
  </div>`;
}

// ── Chain table ───────────────────────────────────────────────────────────────
function renderTable(data) {
  const el = document.getElementById('oc-table');
  if (!el) return;

  const { strikes, atm, underlying } = data;
  if (!strikes.length) {
    el.innerHTML = '<div class="text-center text-muted py-10 text-sm">No data available.</div>';
    return;
  }

  const rows = strikes.map(s => {
    const isAtm = s.strike === atm;
    const ceItm = s.strike < underlying;
    const peItm = s.strike > underlying;

    const rowClass = isAtm ? 'atm-row' : '';

    return `<tr class="${rowClass}">
      <!-- CE side -->
      <td class="r ce-cell${ceItm ? ' itm' : ''} mono text-xs">${fmt(s.ce.iv)}%</td>
      <td class="r ce-cell${ceItm ? ' itm' : ''} mono">${fmt(s.ce.ltp)}</td>
      <td class="r ce-cell${ceItm ? ' itm' : ''} mono text-xs">${fmtOi(s.ce.oi)}</td>
      <td class="r ce-cell${ceItm ? ' itm' : ''} mono text-xs ${s.ce.oiChg >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${fmtOi(s.ce.oiChg)}</td>
      <td class="r ce-cell${ceItm ? ' itm' : ''} mono text-xs">${fmtOi(s.ce.vol)}</td>

      <!-- Strike -->
      <td class="strike-cell font-bold mono text-center${isAtm ? ' atm-strike' : ''}">${s.strike.toLocaleString('en-IN')}</td>

      <!-- PE side -->
      <td class="l pe-cell${peItm ? ' itm' : ''} mono text-xs">${fmtOi(s.pe.vol)}</td>
      <td class="l pe-cell${peItm ? ' itm' : ''} mono text-xs ${s.pe.oiChg >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${fmtOi(s.pe.oiChg)}</td>
      <td class="l pe-cell${peItm ? ' itm' : ''} mono text-xs">${fmtOi(s.pe.oi)}</td>
      <td class="l pe-cell${peItm ? ' itm' : ''} mono">${fmt(s.pe.ltp)}</td>
      <td class="l pe-cell${peItm ? ' itm' : ''} mono text-xs">${fmt(s.pe.iv)}%</td>
    </tr>`;
  }).join('');

  el.innerHTML = `
    <div class="oc-legend mb-2 flex flex-wrap gap-4 text-xs text-muted px-1 pb-2 border-b border-border">
      <span><span class="inline-block w-3 h-3 rounded-sm bg-emerald-900/40 mr-1"></span>CE ITM</span>
      <span><span class="inline-block w-3 h-3 rounded-sm bg-rose-900/40 mr-1"></span>PE ITM</span>
      <span><span class="inline-block w-3 h-3 rounded-sm bg-indigo-900/50 border border-indigo-500/40 mr-1"></span>ATM</span>
    </div>
    <div class="oc-scroll-wrap" style="max-height:520px;overflow-y:auto;overflow-x:auto;">
      <table class="oc-tbl w-full text-sm">
        <thead class="sticky top-0 z-10">
          <tr>
            <th class="r ce-head">IV</th>
            <th class="r ce-head">LTP</th>
            <th class="r ce-head">OI</th>
            <th class="r ce-head">Chg OI</th>
            <th class="r ce-head">Vol</th>
            <th class="strike-head text-center">Strike</th>
            <th class="l pe-head">Vol</th>
            <th class="l pe-head">Chg OI</th>
            <th class="l pe-head">OI</th>
            <th class="l pe-head">LTP</th>
            <th class="l pe-head">IV</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;

  // Scroll ATM row into centre of the viewport
  requestAnimationFrame(() => {
    const wrap = el.querySelector('.oc-scroll-wrap');
    const atmRow = el.querySelector('.atm-row');
    if (wrap && atmRow) {
      const offset = atmRow.offsetTop - wrap.clientHeight / 2 + atmRow.clientHeight / 2;
      wrap.scrollTop = Math.max(0, offset);
    }
  });
}

function fmt(v) {
  if (!v && v !== 0) return '—';
  return v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtOi(v) {
  if (!v && v !== 0) return '—';
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e7) return sign + (abs / 1e7).toFixed(2) + 'Cr';
  if (abs >= 1e5) return sign + (abs / 1e5).toFixed(1) + 'L';
  if (abs >= 1000) return sign + (abs / 1000).toFixed(1) + 'K';
  return String(v);
}
