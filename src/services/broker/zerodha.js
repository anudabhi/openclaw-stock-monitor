/**
 * Zerodha Kite Connect broker adapter (placeholder).
 *
 * To enable:
 *   1. Install: pnpm add kiteconnect
 *   2. Set ZERODHA_API_KEY + ZERODHA_ACCESS_TOKEN in .env
 *   3. Uncomment and implement the methods below
 *   4. Register in src/app.js: registerBroker(new ZerodhaAdapter(...))
 *
 * Kite Connect docs: https://kite.trade/docs/connect/v3/
 */
import { BrokerAdapter } from './base.js';

export class ZerodhaAdapter extends BrokerAdapter {
  constructor({ apiKey, accessToken }) {
    super();
    this._apiKey = apiKey;
    this._accessToken = accessToken;
    // TODO: this._kite = new KiteConnect({ api_key: apiKey });
    // TODO: this._kite.setAccessToken(accessToken);
  }

  get name() { return 'zerodha'; }

  async getQuote(symbol) {
    throw new Error('ZerodhaAdapter.getQuote: not yet implemented');
    // TODO: const data = await this._kite.getQuote([symbol]);
    // return mapKiteQuote(data[symbol]);
  }

  async getHoldings() {
    throw new Error('ZerodhaAdapter.getHoldings: not yet implemented');
    // TODO: return this._kite.getHoldings();
  }

  async getPositions() {
    throw new Error('ZerodhaAdapter.getPositions: not yet implemented');
    // TODO: const { net } = await this._kite.getPositions();
    // return net;
  }

  async getOrders() {
    throw new Error('ZerodhaAdapter.getOrders: not yet implemented');
    // TODO: return this._kite.getOrders();
  }

  async placeOrder(order) {
    throw new Error('ZerodhaAdapter.placeOrder: not yet implemented');
    // TODO: const orderId = await this._kite.placeOrder('regular', {
    //   exchange: 'NSE', tradingsymbol: order.symbol,
    //   transaction_type: order.side, quantity: order.qty,
    //   product: order.product, order_type: order.type,
    //   price: order.price,
    // });
    // return { orderId };
  }
}
