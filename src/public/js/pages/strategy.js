import { content, spin, inr, statBox, renderError } from '../utils.js';

export const title = 'OI Strategy';

const LIVE_POLL_MS = 10_000;
const SIM_POLL_MS = 2_000; // poll faster while a simulation is animating through ticks
let _timer = null;
let _simulating = false;

export async function load() {
  const c = content();
  c.innerHTML = `<div class="page-enter">
    <div id="st-banner"></div>
    <div class="flex items-center justify-between mb-3">
      <div class="text-xs text-muted">Auto-refreshes every ${LIVE_POLL_MS / 1000}s. No real orders are placed — paper trades only.</div>
      <div class="flex gap-2">
        <button id="st-sim-btn" class="btn btn-primary text-xs">Run Simulation</button>
        <button id="st-clear-btn" class="btn text-xs">Clear Sim Data</button>
      </div>
    </div>
    <div id="st-stats" class="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5"></div>
    <div id="st-trade" class="mb-5"></div>
    <div id="st-board" class="card mb-5"></div>
    <div id="st-history" class="card"></div>
  </div>`;

  c.querySelector('#st-sim-btn').addEventListener('click', onRunSimulation);
  c.querySelector('#st-clear-btn').addEventListener('click', onClearSimData);

  await fetchAndRender();
  scheduleNext();
}

export function cleanup() {
  clearTimeout(_timer);
  _timer = null;
}

function scheduleNext() {
  clearTimeout(_timer);
  _timer = setTimeout(async () => {
    await fetchAndRender();
    scheduleNext();
  }, _simulating ? SIM_POLL_MS : LIVE_POLL_MS);
}

async function onRunSimulation() {
  const btn = document.getElementById('st-sim-btn');
  btn.disabled = true;
  try {
    const res = await fetch('/api/strategy/simulate', { method: 'POST' });
    const body = await res.json();
    if (!res.ok) { alert(body.error ?? 'Failed to start simulation'); return; }
    await fetchAndRender();
  } finally {
    btn.disabled = false;
  }
}

async function onClearSimData() {
  await fetch('/api/strategy/simulate', { method: 'DELETE' });
  await fetchAndRender();
}

async function fetchAndRender() {
  try {
    const data = await fetch('/api/strategy').then(r => r.json());
    _simulating = !!data.simulating;
    renderBanner(data);
    renderStats(data);
    renderOpenTrade(data);
    renderBoard(data);
    renderHistory(data);
  } catch {
    renderError('Failed to load strategy data.');
  }
}

function renderBanner(data) {
  const el = document.getElementById('st-banner');
  if (!el) return;
  el.innerHTML = data.simulating
    ? `<div class="card mb-4 border border-amber-500/40 bg-amber-500/10 text-amber-300 text-sm py-2.5">
        ⚡ Simulation running — synthetic test data, not live market. Trades tagged SIM.
      </div>`
    : '';
}

// ── Stat boxes ────────────────────────────────────────────────────────────
function renderStats(data) {
  const el = document.getElementById('st-stats');
  if (!el) return;

  const biasCls = data.tickBias === 'BULLISH' ? 'text-emerald-400'
    : data.tickBias === 'BEARISH' ? 'text-rose-400' : 'text-slate-300';

  const confirmed = data.confirmedBias
    ? `<span class="${data.confirmedBias === 'BULLISH' ? 'text-emerald-400' : 'text-rose-400'}">${data.confirmedBias}</span>`
    : '<span class="text-muted">—</span>';

  const pcrCls = data.pcr >= 1.2 ? 'text-emerald-400' : data.pcr <= 0.8 ? 'text-rose-400' : 'text-amber-400';
  const pcrLabel = data.pcr >= 1.2 ? 'Bullish' : data.pcr <= 0.8 ? 'Bearish' : 'Neutral';

  el.innerHTML = [
    statBox('Underlying', data.underlying ? inr(data.underlying) : '—'),
    statBox('ATM Strike', data.atm ? data.atm.toLocaleString('en-IN') : '—'),
    statBox('PCR', data.pcr != null ? data.pcr.toFixed(2) : '—', pcrCls, data.pcr != null ? pcrLabel : ''),
    statBox('Tick Bias', data.tickBias ?? 'NEUTRAL', biasCls, `score ${data.tickScore ?? 0}`),
    statBox('Confirmed', confirmed),
  ].join('');
}

// ── Open trade ────────────────────────────────────────────────────────────
function renderOpenTrade(data) {
  const el = document.getElementById('st-trade');
  if (!el) return;

  if (!data.openTrade) {
    el.innerHTML = data.entryBlocked
      ? `<div class="card text-sm"><span class="text-amber-400">⚠ Signal confirmed but entry skipped:</span> <span class="text-muted">${data.entryBlocked}</span></div>`
      : `<div class="card text-sm text-muted">No open paper trade. Waiting for a confirmed OI-buildup signal…</div>`;
    return;
  }

  const t = data.openTrade;
  const cur = findLtp(data.board, t.strike, t.optionType) ?? t.entryPrice;
  const pnl = +((cur - t.entryPrice) * t.qty).toFixed(2);
  const pnlPct = ((cur - t.entryPrice) / t.entryPrice) * 100;
  const pnlCls = pnl >= 0 ? 'text-emerald-400' : 'text-rose-400';
  const sideBadge = t.optionType === 'CE' ? 'badge-green' : 'badge-red';

  el.innerHTML = `<div class="card">
    <div class="card-title">Open Paper Trade <span class="badge ${sideBadge}">BUY ${t.optionType}</span>${t.source === 'SIM' ? ' <span class="badge badge-yellow">SIM</span>' : ''}</div>
    <div class="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-2 text-sm">
      <div><div class="text-[11px] text-muted">Strike</div><div class="mono font-semibold">${t.strike}</div></div>
      <div><div class="text-[11px] text-muted">Entry</div><div class="mono font-semibold">${inr(t.entryPrice)}</div></div>
      <div><div class="text-[11px] text-muted">LTP</div><div class="mono font-semibold">${inr(cur)}</div></div>
      <div><div class="text-[11px] text-muted">Qty</div><div class="mono font-semibold">${t.qty}</div></div>
      <div><div class="text-[11px] text-muted">Unrealized P&amp;L</div><div class="mono font-semibold ${pnlCls}">${inr(pnl)} (${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(1)}%)</div></div>
    </div>
    <div class="text-xs text-muted mt-2">Signal: ${t.signal} · Entered ${new Date(t.entryTime * 1000).toLocaleTimeString('en-IN', { hour12: false, timeZone: 'Asia/Kolkata' })} IST</div>
  </div>`;
}

function findLtp(board, strike, optionType) {
  const row = board?.find(b => b.strike === strike && b.optionType === optionType);
  return row?.ltp;
}

// ── Live near-ATM board (option-chain-style layout) ────────────────────────
function pivotBoard(board) {
  const byStrike = new Map();
  for (const b of board ?? []) {
    if (!byStrike.has(b.strike)) byStrike.set(b.strike, { strike: b.strike, ce: null, pe: null });
    byStrike.get(b.strike)[b.optionType.toLowerCase()] = b;
  }
  return [...byStrike.values()].sort((a, b) => a.strike - b.strike);
}

function buildupLabel(side) {
  if (!side || side.buildup === 'NEUTRAL') return '<span class="text-[#2a4060]">—</span>';
  const cls = side.bias === 'BULLISH' ? 'up' : side.bias === 'BEARISH' ? 'down' : '';
  return `<span class="${cls} font-medium">${side.buildup.replace('_', ' ')}</span>`;
}

function renderBoard(data) {
  const el = document.getElementById('st-board');
  if (!el) return;

  const strikes = pivotBoard(data.board);
  const underlying = data.underlying ?? 0;
  const atm = data.atm;

  const rows = strikes.map(row => {
    const isAtm = row.strike === atm;
    const ceItm = row.strike < underlying;
    const peItm = row.strike > underlying;
    const ce = row.ce, pe = row.pe;

    return `<tr class="${isAtm ? 'atm-row' : ''}">
      <td class="r ce-cell${ceItm ? ' itm' : ''} mono text-xs">${ce ? fmtOi(ce.oi) : '—'}</td>
      <td class="r ce-cell${ceItm ? ' itm' : ''} mono text-xs ${ce && ce.oiChg >= 0 ? 'up' : 'down'}">${ce ? fmtOi(ce.oiChg) : '—'}</td>
      <td class="r ce-cell${ceItm ? ' itm' : ''} mono">${ce ? ce.ltp : '—'}</td>
      <td class="r ce-cell${ceItm ? ' itm' : ''} text-xs">${buildupLabel(ce)}</td>

      <td class="strike-cell font-bold mono text-center${isAtm ? ' atm-strike' : ''}">${row.strike.toLocaleString('en-IN')}</td>

      <td class="l pe-cell${peItm ? ' itm' : ''} text-xs">${buildupLabel(pe)}</td>
      <td class="l pe-cell${peItm ? ' itm' : ''} mono">${pe ? pe.ltp : '—'}</td>
      <td class="l pe-cell${peItm ? ' itm' : ''} mono text-xs ${pe && pe.oiChg >= 0 ? 'up' : 'down'}">${pe ? fmtOi(pe.oiChg) : '—'}</td>
      <td class="l pe-cell${peItm ? ' itm' : ''} mono text-xs">${pe ? fmtOi(pe.oi) : '—'}</td>
    </tr>`;
  }).join('');

  el.innerHTML = `
    <div class="card-title">Near-ATM Buildup <span class="badge badge-gray">${strikes.length} strikes</span></div>
    <div class="oc-legend mb-2 flex flex-wrap gap-4 text-xs text-muted px-1 pb-2 border-b border-border">
      <span><span class="inline-block w-3 h-3 rounded-sm bg-emerald-900/40 mr-1"></span>CE ITM</span>
      <span><span class="inline-block w-3 h-3 rounded-sm bg-rose-900/40 mr-1"></span>PE ITM</span>
      <span><span class="inline-block w-3 h-3 rounded-sm bg-indigo-900/50 border border-indigo-500/40 mr-1"></span>ATM</span>
      <span class="up">Bullish buildup</span>
      <span class="down">Bearish buildup</span>
    </div>
    <div class="overflow-x-auto">
      <table class="oc-tbl w-full text-sm">
        <thead>
          <tr>
            <th class="r ce-head">OI</th>
            <th class="r ce-head">Δ OI</th>
            <th class="r ce-head">LTP</th>
            <th class="r ce-head">Buildup</th>
            <th class="strike-head text-center">Strike</th>
            <th class="l pe-head">Buildup</th>
            <th class="l pe-head">LTP</th>
            <th class="l pe-head">Δ OI</th>
            <th class="l pe-head">OI</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="9" class="text-muted text-sm py-6 text-center">Waiting for next poll…</td></tr>'}</tbody>
      </table>
    </div>`;
}

// ── Trade history ─────────────────────────────────────────────────────────
function renderHistory(data) {
  const el = document.getElementById('st-history');
  if (!el) return;

  const s = data.stats ?? { total: 0, wins: 0, losses: 0, winRate: 0, totalPnl: 0 };
  const rows = (data.trades ?? []).map(t => {
    const pnlCls = t.pnl >= 0 ? 'up' : 'down';
    return `<tr>
      <td class="mono text-xs">${t.strike} ${t.optionType}${t.source === 'SIM' ? ' <span class="badge badge-yellow">SIM</span>' : ''}</td>
      <td class="r mono text-xs">${inr(t.entryPrice)}</td>
      <td class="r mono text-xs">${inr(t.exitPrice)}</td>
      <td class="r mono text-xs ${pnlCls}">${inr(t.pnl)}</td>
      <td class="r text-xs text-muted">${t.exitReason}</td>
    </tr>`;
  }).join('');

  el.innerHTML = `
    <div class="card-title">
      Trade History
      <span class="badge badge-gray">${s.total} closed</span>
      <span class="badge ${s.totalPnl >= 0 ? 'badge-green' : 'badge-red'}">${inr(s.totalPnl)}</span>
      <span class="badge badge-indigo">${s.winRate}% win</span>
    </div>
    <div class="overflow-x-auto">
      <table class="tbl">
        <thead><tr><th>Contract</th><th class="r">Entry</th><th class="r">Exit</th><th class="r">P&amp;L</th><th class="r">Reason</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" class="text-muted text-sm py-6 text-center">No closed trades yet.</td></tr>'}</tbody>
      </table>
    </div>`;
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
