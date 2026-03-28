/** @type {Map<string, import('./base.js').BrokerAdapter>} */
const registry = new Map();

/**
 * Register a broker adapter instance.
 * @param {import('./base.js').BrokerAdapter} adapter
 */
export function registerBroker(adapter) {
  registry.set(adapter.name, adapter);
}

/**
 * @param {string} name
 * @returns {import('./base.js').BrokerAdapter | null}
 */
export function getBroker(name) {
  return registry.get(name) ?? null;
}

/** @returns {string[]} */
export function listBrokers() {
  return [...registry.keys()];
}
