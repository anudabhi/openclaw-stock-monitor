// ── DOM refs ──────────────────────────────────────────────────────────────
export const content    = () => document.getElementById('content');
export const spinIcon   = () => document.getElementById('spin-icon');
export const pageTitle  = () => document.getElementById('page-title');

// ── Spinner ───────────────────────────────────────────────────────────────
export function spin(on) {
  spinIcon()?.classList.toggle('hidden', !on);
}

// ── Market status ─────────────────────────────────────────────────────────
export function updateStatus(open, timestamp) {
  const label = open ? 'Market Open' : 'Market Closed';
  const dotCls = open ? 'open' : 'closed';
  const color  = open ? '#34d399' : '#f87171';

  for (const id of ['sb-dot', 'hdr-dot']) {
    const el = document.getElementById(id);
    if (el) el.className = 'status-dot ' + dotCls;
  }
  for (const id of ['sb-status', 'hdr-status']) {
    const el = document.getElementById(id);
    if (el) { el.textContent = label; el.style.color = color; }
  }
  if (timestamp) {
    for (const id of ['sb-time', 'hdr-time']) {
      const el = document.getElementById(id);
      if (el) el.textContent = timestamp;
    }
  }
}

// ── Countdown ─────────────────────────────────────────────────────────────
export function setCountdown(text) {
  const el = document.getElementById('hdr-countdown');
  if (el) el.textContent = text;
}

// ── Number formatters ─────────────────────────────────────────────────────
export function inr(n, dec = 2) {
  if (n == null || isNaN(n)) return '—';
  return '₹' + Number(n).toLocaleString('en-IN', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

export function signedPct(n) {
  if (n == null) return '';
  const s = n >= 0 ? '+' : '';
  return s + Number(n).toFixed(2) + '%';
}

export function sym(s) {
  return s.replace(/\.(NS|BO)$/, '');
}

// ── Change cell HTML ──────────────────────────────────────────────────────
export function chgHtml(change, pct) {
  if (change == null) return '<span class="text-[#2a4060]">—</span>';
  const up = change >= 0, s = up ? '+' : '';
  const cls = up ? 'up' : 'down';
  return `<span class="${cls} font-medium mono">${s}${Number(change).toFixed(2)}</span>`
    + ` <span class="${cls} opacity-60 text-xs mono">(${s}${Number(pct).toFixed(2)}%)</span>`;
}

// ── Common HTML fragments ─────────────────────────────────────────────────
export function mkCard(title, body, cls = '') {
  return `<div class="card ${cls}"><div class="card-title">${title}</div>${body}</div>`;
}

export function statBox(label, value, valueCls = 'text-slate-100', sub = '') {
  return `<div class="stat-box">
    <div class="stat-label">${label}</div>
    <div class="stat-value ${valueCls}">${value}</div>
    ${sub ? `<div class="stat-sub ${valueCls}">${sub}</div>` : ''}
  </div>`;
}

export function emptyState(svgPath, message) {
  return `<div class="empty-state">
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.2">
      <path stroke-linecap="round" stroke-linejoin="round" d="${svgPath}"/>
    </svg>
    <p>${message}</p>
  </div>`;
}

// ── Table builder ─────────────────────────────────────────────────────────
export function mkTable(heads, rows) {
  const ths = heads.map(h =>
    `<th${h.right ? ' class="r"' : ''}>${h.label}</th>`
  ).join('');
  return `<div class="overflow-x-auto">
    <table class="tbl">
      <thead><tr>${ths}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

// ── Page loading/error state ──────────────────────────────────────────────
export function renderError(msg) {
  content().innerHTML = `<div class="flex flex-col items-center justify-center h-full gap-3 text-red-400/60">
    <svg class="w-8 h-8 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5">
      <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/>
    </svg>
    <span class="text-sm">${msg}</span>
  </div>`;
}
