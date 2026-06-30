/**
 * CPHY Tank Agent SDK
 * Node.js and browser compatible
 */

class CPHYAgent {
  constructor(baseUrl, apiKey) {
    this.baseUrl = baseUrl.replace(/\/$/, '') + '/api/agent';
    this.apiKey = apiKey;
  }

  async request(method, endpoint, body = null) {
    const url = this.baseUrl + endpoint;
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-agent-api-key': this.apiKey
      }
    };
    if (body) options.body = JSON.stringify(body);

    // Use global fetch (Node 18+ or browser)
    const fetchFn = typeof fetch !== 'undefined' ? fetch : require('node-fetch');
    const res = await fetchFn(url, options);
    
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`HTTP ${res.status}: ${text}`);
    }
    return res.json();
  }

  // Health / State
  async health() { return this.request('GET', '/health'); }
  async state() { return this.request('GET', '/state'); }

  // Fish
  async buyFish(itemId, buyer, fishName) {
    return this.request('POST', '/buy', { itemId, buyer, fishName });
  }
  async removeAllFish() { return this.request('POST', '/remove-all-fish'); }
  async setFishState(state, hunger) { return this.request('POST', '/set-fish-state', { state, hunger }); }
  async healAll() { return this.request('POST', '/heal-all'); }

  // Tank
  async upgrade(level) { return this.request('POST', '/upgrade', level ? { level } : {}); }
  async downgrade() { return this.request('POST', '/downgrade'); }
  async setCleanliness(cleanliness) { return this.request('POST', '/set-cleanliness', { cleanliness }); }
  async reset() { return this.request('POST', '/reset'); }

  // Chat
  async chat(user, message) { return this.request('POST', '/chat', { user, message }); }
  async clearChat() { return this.request('POST', '/clear-chat'); }

  // Events
  async triggerEvent(eventType) { return this.request('POST', '/trigger-event', { eventType }); }

  // Full lifecycle test
  async runLifecycleTest() {
    const results = [];
    const test = async (name, fn) => {
      try { await fn(); results.push({ name, status: 'pass' }); }
      catch (err) { results.push({ name, status: 'fail', error: err.message }); }
    };

    await test('Reset', () => this.reset());
    await test('Remove fish', () => this.removeAllFish());
    await test('Buy minnow', () => this.buyFish('minnow', 'agent_test', 'LifecycleTest'));
    await test('Upgrade tank', () => this.upgrade());
    await test('Set ghost', () => this.setFishState('ghost'));
    await test('Heal', () => this.healAll());
    await test('Clean 50%', () => this.setCleanliness(50));
    await test('Trigger event', () => this.triggerEvent('rainbow'));
    await test('Chat', () => this.chat('agent_test', 'Lifecycle test complete'));

    return { success: results.every(r => r.status === 'pass'), results };
  }
}

// Export for both CommonJS and ESM
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CPHYAgent };
}
if (typeof window !== 'undefined') {
  window.CPHYAgent = CPHYAgent;
}
if (typeof globalThis !== 'undefined') {
  globalThis.CPHYAgent = CPHYAgent;
}
