/**
 * Upstox API v2 broker adapter.
 *
 * Setup:
 *   1. Create an app at https://developer.upstox.com/
 *   2. Set redirect URI to: http://localhost:3000/api/brokers/upstox/callback
 *   3. Add to .env:
 *        UPSTOX_API_KEY=your_api_key
 *        UPSTOX_API_SECRET=your_api_secret
 *        UPSTOX_REDIRECT_URI=http://localhost:3000/api/brokers/upstox/callback
 *   4. Click "Connect" on the Brokers page to start the OAuth flow.
 *
 * Note: Upstox access tokens expire daily. Re-connect each trading day.
 */

import { BrokerAdapter } from './base.js';

const BASE = 'https://api.upstox.com/v2';

export class UpstoxAdapter extends BrokerAdapter {
  /**
   * @param {{ apiKey: string, apiSecret: string, redirectUri: string, accessToken?: string }} cfg
   */
  constructor({ apiKey, apiSecret, redirectUri, accessToken = null }) {
    super();
    this._apiKey      = apiKey;
    this._apiSecret   = apiSecret;
    this._redirectUri = redirectUri;
    this._token       = accessToken;
  }

  get name() { return 'upstox'; }

  setToken(token) { this._token = token; }
  getToken()      { return this._token; }
  isConnected()   { return !!this._token; }

  // ── OAuth helpers ────────────────────────────────────────────────────────

  getAuthUrl() {
    const params = new URLSearchParams({
      client_id:     this._apiKey,
      redirect_uri:  this._redirectUri,
      response_type: 'code',
    });
    return `https://api.upstox.com/v2/login/authorization/dialog?${params}`;
  }

  async exchangeCode(code) {
    const res = await fetch(`${BASE}/login/authorization/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        code,
        client_id:     this._apiKey,
        client_secret: this._apiSecret,
        redirect_uri:  this._redirectUri,
        grant_type:    'authorization_code',
      }),
    });
    const data = await res.json();
    console.log('[upstox exchangeCode] status:', res.status, 'response keys:', Object.keys(data));
    if (!res.ok) throw new Error(data.message ?? data.errors?.[0]?.message ?? `Token exchange failed: ${res.status}`);
    // Upstox v2 may return token flat or nested under data.data
    const token = data.access_token ?? data.data?.access_token;
    this._token = token;
    return token;
  }

  // ── Internal request helper ───────────────────────────────────────────────

  async _get(path, params = {}) {
    if (!this._token) throw new Error('Upstox not connected. Please log in.');
    const qs = new URLSearchParams(params).toString();
    const url = `${BASE}${path}${qs ? '?' + qs : ''}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${this._token}`, Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message ?? data.errors?.[0]?.message ?? `Upstox error ${res.status}`);
    return data;
  }

  async _post(path, body) {
    if (!this._token) throw new Error('Upstox not connected. Please log in.');
    const res = await fetch(`${BASE}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this._token}`, Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message ?? data.errors?.[0]?.message ?? `Upstox error ${res.status}`);
    return data;
  }

  // ── BrokerAdapter methods ─────────────────────────────────────────────────

  /**
   * Get a live quote.
   * instrument_key format: "NSE_EQ|{ISIN}" e.g. "NSE_EQ|INE009A01021"
   * For indices: "NSE_INDEX|Nifty 50"
   */
  async getQuote(instrumentKey) {
    const data = await this._get('/market-quote/quotes', { instrument_key: instrumentKey });
    const quote = Object.values(data.data ?? {})[0];
    if (!quote) throw new Error('No quote data returned');
    const price     = quote.last_price;
    const prevClose = quote.ohlc?.close ?? price;
    return {
      symbol:    instrumentKey,
      name:      quote.instrument_token ?? instrumentKey,
      price,
      prevClose,
      change:    price - prevClose,
      changePct: ((price - prevClose) / prevClose) * 100,
      high:      quote.ohlc?.high,
      low:       quote.ohlc?.low,
      volume:    quote.volume,
    };
  }

  async getHoldings() {
    const data = await this._get('/portfolio/long-term-holdings');
    return (data.data ?? []).map(h => ({
      symbol:       h.tradingsymbol,
      isin:         h.isin,
      exchange:     h.exchange,
      qty:          h.quantity,
      avgPrice:     h.average_price,
      currentPrice: h.last_price,
      pnl:          h.pnl,
      pnlPct:       h.average_price > 0 ? (h.pnl / (h.average_price * h.quantity)) * 100 : 0,
      dayChange:    h.day_change,
      dayChangePct: h.day_change_percentage,
    }));
  }

  async getPositions() {
    const data = await this._get('/portfolio/short-term-positions');
    return (data.data ?? []).map(p => ({
      symbol:       p.tradingsymbol,
      exchange:     p.exchange,
      product:      p.product,
      qty:          p.quantity,
      avgPrice:     p.average_price,
      currentPrice: p.last_price,
      pnl:          p.pnl,
      buyQty:       p.buy_quantity,
      sellQty:      p.sell_quantity,
    }));
  }

  async getOrders() {
    const data = await this._get('/order/retrieve-all');
    return (data.data ?? []).map(o => ({
      orderId:   o.order_id,
      symbol:    o.tradingsymbol,
      exchange:  o.exchange,
      qty:       o.quantity,
      price:     o.price,
      avgPrice:  o.average_price,
      status:    o.status,
      type:      o.order_type,
      side:      o.transaction_type,
      product:   o.product,
      placedAt:  o.order_timestamp,
    }));
  }

  /**
   * Place an order.
   * @param {{ instrumentKey: string, qty: number, side: 'BUY'|'SELL', type: 'MARKET'|'LIMIT', price?: number, product: 'D'|'I'|'CO'|'OCO' }} order
   * product: D=Delivery(CNC), I=Intraday(MIS), CO=Cover Order, OCO=Bracket Order
   */
  async placeOrder(order) {
    const data = await this._post('/order/place', {
      quantity:         order.qty,
      product:          order.product ?? 'D',
      validity:         'DAY',
      price:            order.price ?? 0,
      tag:              'openclaw',
      instrument_token: order.instrumentKey,
      order_type:       order.type ?? 'MARKET',
      transaction_type: order.side,
      disclosed_quantity: 0,
      trigger_price:    0,
      is_amo:           false,
    });
    return { orderId: data.data?.order_id };
  }

  // ── Extra endpoints ───────────────────────────────────────────────────────

  async getProfile() {
    const data = await this._get('/user/profile');
    return data.data ?? {};
  }

  async getFunds() {
    const data = await this._get('/user/get-funds-and-margin', { segment: 'SEC' });
    return data.data ?? {};
  }
}
