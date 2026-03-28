import { content, spin, updateStatus, setCountdown, inr, chgHtml, sym, mkCard, statBox } from '../utils.js';
import { renderError } from '../utils.js';

export const title = 'Market Overview';

let timer;
let _active = false;

export function cleanup() {
  _active = false;
  clearInterval(timer);
  timer = null;
  setCountdown('');
}

export async function load() {
  _active = true;
  spin(true);
  try {
    const d = await fetch('/api/market').then(r => r.json());
    if (!_active) return;          // navigated away while fetching
    render(d);
    startAutoRefresh();
  } catch {
    if (!_active) return;
    renderError('Failed to load market data. Check your connection.');
  } finally {
    spin(false);
  }
}

function startAutoRefresh() {
  clearInterval(timer);
  let tick = 60;
  setCountdown(tick + 's');
  timer = setInterval(() => {
    if (!_active) { clearInterval(timer); setCountdown(''); return; }
    tick--;
    setCountdown(tick + 's');
    if (tick <= 0) {
      clearInterval(timer);
      load();
    }
  }, 1000);
}

function render(d) {
  updateStatus(d.marketOpen, d.timestamp + ' IST');

  // Top stat boxes — first 4 indices
  const statBoxes = d.indices.slice(0, 4).map(idx => {
    const up = idx.change >= 0, s = up ? '+' : '';
    const vc = up ? 'up' : 'down';
    return statBox(
      idx.name,
      idx.price ? inr(idx.price) : '—',
      'text-slate-100',
      idx.change != null
        ? `<span class="${vc}">${s}${Number(idx.change).toFixed(2)} (${s}${Number(idx.changePct).toFixed(2)}%)</span>`
        : ''
    );
  }).join('');

  // Indices table
  const idxRows = d.indices.map(idx =>
    `<tr>
      <td class="font-medium text-slate-200">${idx.name}</td>
      <td class="r mono">${idx.price ? inr(idx.price) : '—'}</td>
      <td class="r">${chgHtml(idx.change, idx.changePct)}</td>
    </tr>`
  ).join('');

  // Gainers
  const gainRows = d.gainers.map(g =>
    `<tr>
      <td><span class="font-semibold">${sym(g.symbol)}</span></td>
      <td class="r mono">${inr(g.price)}</td>
      <td class="r">${chgHtml(g.change, g.changePct)}</td>
    </tr>`
  ).join('');

  // Losers
  const lossRows = d.losers.map(l =>
    `<tr>
      <td><span class="font-semibold">${sym(l.symbol)}</span></td>
      <td class="r mono">${inr(l.price)}</td>
      <td class="r">${chgHtml(l.change, l.changePct)}</td>
    </tr>`
  ).join('');

  const thead = `<thead><tr><th>Name</th><th class="r">Price</th><th class="r">Change</th></tr></thead>`;
  const tbl = (rows) => `<div class="overflow-x-auto"><table class="tbl">${thead}<tbody>${rows}</tbody></table></div>`;

  content().innerHTML = `<div class="page-enter
  ">
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">${statBoxes}</div>
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      ${mkCard('All Indices', tbl(idxRows))}
      ${mkCard('Top Gainers <span class="badge badge-green">Nifty 50</span>', tbl(gainRows))}
      ${mkCard('Top Losers <span class="badge badge-red">Nifty 50</span>', tbl(lossRows))}
    </div>
  </div>`;
}
