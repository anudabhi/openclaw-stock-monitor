/**
 * Abstract base class for broker adapters.
 *
 * Each broker integration extends this and implements all methods.
 * Planned integrations: Zerodha Kite, Upstox, Angel One, Dhan.
 */
export class BrokerAdapter {
  /** @returns {string} unique broker identifier */
  get name() { throw new Error(`${this.constructor.name} must implement name`); }

  /**
   * Fetch a live quote for a symbol in broker's native format.
   * @param {string} symbol
   * @returns {Promise<{ symbol, price, change, changePct, high, low, volume }>}
   */
  async getQuote(symbol) { throw new Error('not implemented'); }

  /**
   * Fetch all long-term holdings from the broker's demat account.
   * @returns {Promise<Array<{ symbol, qty, avgPrice, currentPrice, pnl, pnlPct }>>}
   */
  async getHoldings() { throw new Error('not implemented'); }

  /**
   * Fetch intraday positions.
   * @returns {Promise<Array<{ symbol, qty, avgPrice, currentPrice, pnl, product }>>}
   */
  async getPositions() { throw new Error('not implemented'); }

  /**
   * Fetch today's orders.
   * @returns {Promise<Array<{ orderId, symbol, qty, price, status, type, side }>>}
   */
  async getOrders() { throw new Error('not implemented'); }

  /**
   * Place a market or limit order.
   * @param {{ symbol, qty, side: 'BUY'|'SELL', type: 'MARKET'|'LIMIT', price?: number, product: 'CNC'|'MIS' }} order
   * @returns {Promise<{ orderId: string }>}
   */
  async placeOrder(order) { throw new Error('not implemented'); }
}
