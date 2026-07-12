/**
 * NIFTY OI-buildup paper-trading strategy engine.
 *
 * Every POLL_MS, fetches the live NIFTY option chain and compares each
 * near-ATM strike's OI + LTP against the previous poll to classify a
 * "buildup" per contract (CE and PE are independent instruments):
 *
 *   price up,   OI up   -> LONG_BUILDUP    (new buyers entering)
 *   price down, OI up   -> SHORT_BUILDUP   (new writers/sellers entering)
 *   price up,   OI down -> SHORT_COVERING  (writers closing shorts)
 *   price down, OI down -> LONG_UNWINDING  (buyers closing longs)
 *
 * Each buildup maps to a directional bias on the underlying. Call and put
 * buildups imply opposite things for the same price/OI pattern:
 *
 *   CE: LONG_BUILDUP/SHORT_COVERING -> BULLISH   SHORT_BUILDUP/LONG_UNWINDING -> BEARISH
 *   PE: SHORT_BUILDUP/LONG_UNWINDING -> BULLISH   LONG_BUILDUP/SHORT_COVERING -> BEARISH
 *
 * Near-ATM strikes vote on an aggregate bias each tick. A bias needs to
 * repeat for CONFIRM_TICKS consecutive ticks (reduces single-tick noise)
 * before it opens (or reverses) a paper trade. Only one trade is open at
 * a time. Exit is whichever comes first: target %, stop-loss %, or a
 * confirmed opposite bias.
 *
 * `runSimulation()` replays a scripted synthetic scenario through this same
 * classify/bias/paper-trade pipeline (tagged source: 'SIM') so the engine
 * can be exercised outside market hours.
 *
 * Two guardrails sit in front of entry, on top of the confirmed bias:
 *   - PCR filter: skip a CE entry if board-wide PCR reads bearish (<=0.8),
 *     skip a PE entry if it reads bullish (>=1.2) — don't fight the broader
 *     put/call skew for a localized ATM buildup.
 *   - Wall check: skip entry if a nearby strike in the trade's direction
 *     (calls above spot for CE, puts below spot for PE) is carrying
 *     WALL_RATIO x the ATM strike's OI — that strike tends to cap the move.
 */

import { fetchOptionChain, parseOptionChain } from './nse.js';
import { isMarketOpen } from './market.js';
import {
  insertSignals, pruneSignals,
  getOpenTrade, openPaperTrade, closePaperTrade,
  listClosedTrades, getTradeStats, resetSimData,
} from '../db/strategy.js';

export const POLL_MS = 10_000;
const NEAR_ATM_STRIKES = 3;   // ATM ± this many strikes vote on bias
const BIAS_THRESHOLD = 3;     // net bullish-bearish votes needed to call a tick's bias
const CONFIRM_TICKS = 2;      // consecutive ticks required before acting
const TARGET_PCT = 0.30;      // +30% premium -> exit
const STOPLOSS_PCT = 0.15;    // -15% premium -> exit
const LOT_SIZE = 75;          // NIFTY lot size (update if NSE revises it)
const PRUNE_EVERY_N_TICKS = 30; // ~5 min at 10s polls
const PCR_BEARISH_MAX = 0.8;  // board-wide PCR at/below this reads bearish -> block CE entries
const PCR_BULLISH_MIN = 1.2;  // board-wide PCR at/above this reads bullish -> block PE entries
const WALL_RATIO = 1.5;       // nearby strike OI >= this x ATM's OI -> treat as a resistance/support wall

const CE_BIAS = {
  LONG_BUILDUP: 'BULLISH', SHORT_COVERING: 'BULLISH',
  SHORT_BUILDUP: 'BEARISH', LONG_UNWINDING: 'BEARISH',
};
const PE_BIAS = {
  SHORT_BUILDUP: 'BULLISH', LONG_UNWINDING: 'BULLISH',
  LONG_BUILDUP: 'BEARISH', SHORT_COVERING: 'BEARISH',
};

let _timer = null;
let _tickCount = 0;
let _prevStrikes = null; // Map<strike, {ce:{oi,ltp}, pe:{oi,ltp}}>
let _consecutiveBias = 0;
let _lastBiasDirection = null;
let _simRunning = false;

// In-memory state for the dashboard (avoids a DB round trip every 10s)
const _state = {
  running: false,
  simulating: false,
  lastPollAt: null,
  lastError: null,
  underlying: null,
  expiry: null,
  atm: null,
  pcr: null,
  tickBias: 'NEUTRAL',
  tickScore: 0,
  confirmedBias: null,
  entryBlocked: null, // reason the last confirmed signal didn't turn into a trade, if any
  board: [], // latest classification for near-ATM strikes
};

export function getState() {
  return {
    ..._state,
    openTrade: getOpenTrade() ?? null,
    trades: listClosedTrades(20),
    stats: getTradeStats(),
  };
}

export function startStrategyPoller() {
  if (_timer) return;
  _state.running = true;
  _timer = setInterval(tick, POLL_MS);
  tick(); // fire immediately on boot
}

export function stopStrategyPoller() {
  clearInterval(_timer);
  _timer = null;
  _state.running = false;
}

async function tick() {
  try {
    const raw = await fetchOptionChain('NIFTY');
    const data = parseOptionChain(raw);
    processTick(data, 'LIVE');
  } catch (err) {
    _state.lastError = err.message;
  }
}

/** Core per-tick pipeline, shared by the live poller and the simulator. */
function processTick(data, source) {
  _state.underlying = data.underlying;
  _state.expiry = data.expiry;
  _state.atm = data.atm;
  _state.pcr = data.pcr ?? null;
  _state.lastPollAt = Date.now();
  _state.lastError = null;

  const atmIdx = data.strikes.findIndex(s => s.strike === data.atm);
  const near = atmIdx === -1
    ? []
    : data.strikes.slice(Math.max(0, atmIdx - NEAR_ATM_STRIKES), atmIdx + NEAR_ATM_STRIKES + 1);

  const board = [];
  const signalRows = [];
  let score = 0;

  for (const s of near) {
    for (const side of ['ce', 'pe']) {
      const optionType = side.toUpperCase();
      const cur = s[side];
      const prev = _prevStrikes?.get(s.strike)?.[side];
      const oiChg = prev ? cur.oi - prev.oi : 0;
      const priceChg = prev ? +(cur.ltp - prev.ltp).toFixed(2) : 0;
      const buildup = classify(oiChg, priceChg);
      const bias = buildup && (side === 'ce' ? CE_BIAS[buildup] : PE_BIAS[buildup]);

      if (bias === 'BULLISH') score++;
      if (bias === 'BEARISH') score--;

      board.push({ strike: s.strike, optionType, oi: cur.oi, oiChg, ltp: cur.ltp, priceChg, buildup: buildup ?? 'NEUTRAL', bias: bias ?? null });

      if (buildup) {
        signalRows.push({ expiry: data.expiry, strike: s.strike, optionType, buildup, oi: cur.oi, oiChg, ltp: cur.ltp, priceChg, source });
      }
    }
  }

  _state.board = board;
  _state.tickScore = score;
  _state.tickBias = score >= BIAS_THRESHOLD ? 'BULLISH' : score <= -BIAS_THRESHOLD ? 'BEARISH' : 'NEUTRAL';

  if (signalRows.length) insertSignals(signalRows);

  // Track consecutive same-direction ticks
  if (_state.tickBias !== 'NEUTRAL' && _state.tickBias === _lastBiasDirection) {
    _consecutiveBias++;
  } else {
    _lastBiasDirection = _state.tickBias;
    _consecutiveBias = _state.tickBias === 'NEUTRAL' ? 0 : 1;
  }
  _state.confirmedBias = _consecutiveBias >= CONFIRM_TICKS ? _lastBiasDirection : null;

  manageTrade(data, source, near);

  // Snapshot current strikes for next tick's delta
  _prevStrikes = new Map(data.strikes.map(s => [s.strike, { ce: { oi: s.ce.oi, ltp: s.ce.ltp }, pe: { oi: s.pe.oi, ltp: s.pe.ltp } }]));

  if (++_tickCount % PRUNE_EVERY_N_TICKS === 0) pruneSignals();
}

function classify(oiChg, priceChg) {
  if (oiChg === 0 || priceChg === 0) return null; // not enough signal
  if (priceChg > 0) return oiChg > 0 ? 'LONG_BUILDUP' : 'SHORT_COVERING';
  return oiChg > 0 ? 'SHORT_BUILDUP' : 'LONG_UNWINDING';
}

/** Nearby strike in the trade's direction carrying an outsized OI wall vs the ATM strike? */
function hasWall(near, atm, side, atmOi) {
  const dir = side === 'ce' ? 1 : -1; // calls above spot cap upside, puts below spot cap downside
  return near.some(s => Math.sign(s.strike - atm) === dir && s[side].oi >= atmOi * WALL_RATIO);
}

function manageTrade(data, source, near) {
  const open = getOpenTrade();

  if (open) {
    const s = data.strikes.find(x => x.strike === open.strike);
    const ltp = open.optionType === 'CE' ? s?.ce?.ltp : s?.pe?.ltp;
    if (ltp == null) return;

    const changePct = (ltp - open.entryPrice) / open.entryPrice;
    const opposite = open.optionType === 'CE' ? 'BEARISH' : 'BULLISH';

    let exitReason = null;
    if (changePct >= TARGET_PCT) exitReason = 'TARGET';
    else if (changePct <= -STOPLOSS_PCT) exitReason = 'STOPLOSS';
    else if (_state.confirmedBias === opposite) exitReason = 'OPPOSITE_SIGNAL';

    if (exitReason) {
      const pnl = +((ltp - open.entryPrice) * open.qty).toFixed(2);
      closePaperTrade(open.id, { exitPrice: ltp, exitReason, pnl });
      _consecutiveBias = 0; // require a fresh confirmation before re-entering
      _lastBiasDirection = null;
    }
    return;
  }

  _state.entryBlocked = null;
  if (!_state.confirmedBias) return;
  if (source === 'LIVE' && !isMarketOpen()) return;

  const optionType = _state.confirmedBias === 'BULLISH' ? 'CE' : 'PE';

  if (optionType === 'CE' && data.pcr <= PCR_BEARISH_MAX) {
    _state.entryBlocked = `PCR ${data.pcr} reads bearish — skipping CE entry`;
    return;
  }
  if (optionType === 'PE' && data.pcr >= PCR_BULLISH_MIN) {
    _state.entryBlocked = `PCR ${data.pcr} reads bullish — skipping PE entry`;
    return;
  }

  const strikeData = data.strikes.find(x => x.strike === data.atm);
  const entryPrice = optionType === 'CE' ? strikeData?.ce?.ltp : strikeData?.pe?.ltp;
  if (!entryPrice) return;

  const atmOi = optionType === 'CE' ? strikeData.ce.oi : strikeData.pe.oi;
  if (hasWall(near, data.atm, optionType.toLowerCase(), atmOi)) {
    _state.entryBlocked = `${optionType === 'CE' ? 'Call resistance' : 'Put support'} wall nearby — skipping ${optionType} entry`;
    return;
  }

  openPaperTrade({
    expiry: data.expiry,
    strike: data.atm,
    optionType,
    signal: _state.confirmedBias,
    qty: LOT_SIZE,
    entryPrice,
    source,
  });
  _consecutiveBias = 0;
  _lastBiasDirection = null;
}

// ── Simulator ─────────────────────────────────────────────────────────────
// A scripted bullish-then-bearish scenario, seeded from real NIFTY strikes,
// that reliably walks the engine through: buildup classification -> 2-tick
// confirmation -> CE entry -> +30% target exit -> reversal -> PE entry ->
// +30% target exit. Deltas are applied uniformly across all 7 strikes.
const SIM_TICK_MS = 2500;
const SIM_BASE_STRIKES = [
  { strike: 24050, ce: { oi: 14334, ltp: 207.30 }, pe: { oi: 51761, ltp: 40.90 } },
  { strike: 24100, ce: { oi: 43051, ltp: 167.70 }, pe: { oi: 122920, ltp: 52.40 } },
  { strike: 24150, ce: { oi: 68897, ltp: 135.15 }, pe: { oi: 121695, ltp: 67.75 } },
  { strike: 24200, ce: { oi: 144699, ltp: 104.00 }, pe: { oi: 158389, ltp: 88.05 } },
  { strike: 24250, ce: { oi: 86704, ltp: 78.40 }, pe: { oi: 53552, ltp: 111.15 } },
  { strike: 24300, ce: { oi: 144630, ltp: 58.30 }, pe: { oi: 37771, ltp: 141.10 } },
  { strike: 24350, ce: { oi: 46474, ltp: 41.50 }, pe: { oi: 7175, ltp: 174.20 } },
];
const SIM_UNDERLYING = 24206.9;
const SIM_ATM = 24200;
const SIM_EXPIRY = 'SIM-EXPIRY';
const SIM_TICKS = [
  null, // seed tick: establishes baseline, no deltas
  { ceOiChg: 2200, ceLtpChg: 6, peOiChg: 1600, peLtpChg: -4 },   // bullish buildup #1
  { ceOiChg: 2400, ceLtpChg: 7, peOiChg: 1700, peLtpChg: -4 },   // bullish buildup #2 -> confirms BULLISH, opens CE
  { ceOiChg: 1800, ceLtpChg: 22, peOiChg: 500, peLtpChg: -3 },   // CE premium climbing
  { ceOiChg: 1500, ceLtpChg: 25, peOiChg: 300, peLtpChg: -2 },   // CE premium climbing -> crosses +30% target, exits
  { ceOiChg: -1800, ceLtpChg: -9, peOiChg: 2000, peLtpChg: 11 }, // bearish reversal #1
  { ceOiChg: -2000, ceLtpChg: -10, peOiChg: 2200, peLtpChg: 12 }, // bearish reversal #2 -> confirms BEARISH, opens PE
  { ceOiChg: -500, ceLtpChg: -4, peOiChg: 1200, peLtpChg: 26 },  // PE premium climbing
  { ceOiChg: -300, ceLtpChg: -3, peOiChg: 900, peLtpChg: 28 },   // PE premium climbing -> crosses +30% target, exits
];

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function seedWorld() {
  return new Map(SIM_BASE_STRIKES.map(s => [s.strike, { ce: { ...s.ce }, pe: { ...s.pe } }]));
}

function applyDeltas(world, delta) {
  if (!delta) return;
  for (const w of world.values()) {
    w.ce.oi = Math.max(0, w.ce.oi + delta.ceOiChg);
    w.ce.ltp = Math.max(0.05, +(w.ce.ltp + delta.ceLtpChg).toFixed(2));
    w.pe.oi = Math.max(0, w.pe.oi + delta.peOiChg);
    w.pe.ltp = Math.max(0.05, +(w.pe.ltp + delta.peLtpChg).toFixed(2));
  }
}

function worldToChain(world) {
  const strikes = [...world.entries()]
    .map(([strike, v]) => ({ strike, ce: { ...v.ce }, pe: { ...v.pe } }))
    .sort((a, b) => a.strike - b.strike);
  const totalCEOI = strikes.reduce((sum, s) => sum + s.ce.oi, 0);
  const totalPEOI = strikes.reduce((sum, s) => sum + s.pe.oi, 0);
  const pcr = totalCEOI > 0 ? +(totalPEOI / totalCEOI).toFixed(2) : 0;
  return { underlying: SIM_UNDERLYING, expiry: SIM_EXPIRY, atm: SIM_ATM, pcr, strikes };
}

/** Kick off the synthetic scenario. Throws synchronously if not eligible to start. */
export function startSimulation() {
  if (_simRunning) throw new Error('Simulation already running.');
  if (getOpenTrade()) throw new Error('Close (or wait out) the open trade before running a simulation.');

  _simRunning = true;
  _state.simulating = true;
  runSimulationAsync().catch(err => { _state.lastError = err.message; });
}

async function runSimulationAsync() {
  const wasPolling = !!_timer;
  if (_timer) { clearInterval(_timer); _timer = null; }

  // Start the scenario from a clean comparison baseline
  _prevStrikes = null;
  _consecutiveBias = 0;
  _lastBiasDirection = null;

  try {
    const world = seedWorld();
    for (const delta of SIM_TICKS) {
      applyDeltas(world, delta);
      processTick(worldToChain(world), 'SIM');
      await sleep(SIM_TICK_MS);
    }
  } finally {
    _simRunning = false;
    _state.simulating = false;
    // Force a clean baseline before real polling resumes
    _prevStrikes = null;
    _consecutiveBias = 0;
    _lastBiasDirection = null;
    if (wasPolling) {
      _timer = setInterval(tick, POLL_MS);
      tick();
    }
  }
}

export function clearSimData() {
  resetSimData();
}
