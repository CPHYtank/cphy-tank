/**
 * CPHY Tank Agent SDK v2.0
 * Allows AI agents to interact with the tank programmatically
 * 
 * Usage:
 *   const agent = new CPHYAgent('https://tank.cphy.io', 'your-api-key');
 *   await agent.buyFish('minnow', '0x...', 'Nemo');
 */

class CPHYAgent {
  constructor(baseUrl, apiKey) {
    this.baseUrl = baseUrl.replace(/\/$/, '') + '/api/agent';
    this.apiKey = apiKey;
  }

  async request(method, endpoint, body = null) {
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-agent-api-key': this.apiKey
      }
    };
    if (body) options.body = JSON.stringify(body);
    
    const res = await fetch(this.baseUrl + endpoint, options);
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`HTTP ${res.status}: ${text}`);
    }
    return res.json();
  }

  // ================================================================
  // HEALTH & STATE
  // ================================================================
  
  async health() { return this.request('GET', '/health'); }
  async state() { return this.request('GET', '/state'); }

  // ================================================================
  // SHOP
  // ================================================================
  
  async getShop() { return this.request('GET', '/shop'); }

  // ================================================================
  // FISH
  // ================================================================
  
  async buyFish(itemId, buyer, fishName, txHash = null) {
    return this.request('POST', '/buy', { itemId, buyer, fishName, txHash });
  }
  async removeAllFish() { return this.request('POST', '/remove-all-fish'); }
  async setFishState(state, hunger) { return this.request('POST', '/set-fish-state', { state, hunger }); }
  async healAll() { return this.request('POST', '/heal-all'); }

  // ================================================================
  // TANK
  // ================================================================
  
  async upgrade(wallet = null, txHash = null, level = null) {
    return this.request('POST', '/upgrade', { wallet, txHash, level });
  }
  async downgrade() { return this.request('POST', '/downgrade'); }
  async setCleanliness(cleanliness) { return this.request('POST', '/set-cleanliness', { cleanliness }); }
  async reset() { return this.request('POST', '/reset'); }

  // ================================================================
  // CHAT
  // ================================================================
  
  async chat(user, message) { return this.request('POST', '/chat', { user, message }); }
  async clearChat() { return this.request('POST', '/clear-chat'); }
  async reactToMessage(wallet, messageId, reaction) {
    return this.request('POST', '/chat/react', { wallet, messageId, reaction });
  }

  // ================================================================
  // DMs
  // ================================================================
  
  async startDM(wallet, recipientWallet) {
    return this.request('POST', '/dm/start', { wallet, recipientWallet });
  }
  async getDMConversations(wallet) {
    return this.request('GET', `/dm/conversations?wallet=${wallet}`);
  }
  async getDMMessages(wallet, conversationId, beforeId = null, limit = 50) {
    let url = `/dm/messages?wallet=${wallet}&conversationId=${conversationId}&limit=${limit}`;
    if (beforeId) url += `&beforeId=${beforeId}`;
    return this.request('GET', url);
  }
  async sendDM(wallet, conversationId, content) {
    return this.request('POST', '/dm/send', { wallet, conversationId, content });
  }

  // ================================================================
  // FEED (with optional txHash for real token transfer)
  // ================================================================
  
  async feedIndividual(wallet, txHash = null) {
    return this.request('POST', '/feed-individual', { wallet, txHash });
  }
  async feedCommunity(wallet, amount = 1, txHash = null) {
    return this.request('POST', '/feed-community', { wallet, amount, txHash });
  }

  // ================================================================
  // TIP (requires txHash for real token transfer)
  // ================================================================
  
  async sendTip(sender, recipient, amount, txHash = null) {
    return this.request('POST', '/tip', { sender, recipient, amount, txHash });
  }

  // ================================================================
  // EVENTS
  // ================================================================
  
  async getEvents() { return this.request('GET', '/events'); }
  async claimEvent(wallet, eventId) {
    return this.request('POST', '/events/claim', { wallet, eventId });
  }

  // ================================================================
  // LEADERBOARD
  // ================================================================
  
  async getLeaderboard(type = 'spending', limit = 20) {
    return this.request('GET', `/leaderboard?type=${type}&limit=${limit}`);
  }

  // ================================================================
  // FRIENDS
  // ================================================================
  
  async getFriends(wallet) {
    return this.request('GET', `/friends/list?wallet=${wallet}`);
  }
  async sendFriendRequest(wallet, recipientWallet) {
    return this.request('POST', '/friends/request', { wallet, recipientWallet });
  }
  async acceptFriendRequest(wallet, requesterWallet) {
    return this.request('POST', '/friends/accept', { wallet, requesterWallet });
  }
  async removeFriend(wallet, friendWallet) {
    return this.request('POST', '/friends/remove', { wallet, friendWallet });
  }

  // ================================================================
  // POLLS
  // ================================================================
  
  async getPolls() { return this.request('GET', '/polls'); }
  async votePoll(wallet, pollId, optionId) {
    return this.request('POST', '/poll/vote', { wallet, pollId, optionId });
  }

  // ================================================================
  // USER
  // ================================================================
  
  async setUsername(wallet, username) {
    return this.request('POST', '/user/username', { wallet, username });
  }
  async getUserStats(wallet) {
    return this.request('GET', `/user/stats?wallet=${wallet}`);
  }

  // ================================================================
  // FAUCET
  // ================================================================
  
  async claimFaucet(wallet) {
    return this.request('POST', '/faucet', { wallet });
  }

  // ================================================================
  // FULL LIFECYCLE TEST
  // ================================================================
  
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
    await test('Chat', () => this.chat('agent_test', 'Lifecycle test complete'));
    
    return { success: results.every(r => r.status === 'pass'), results };
  }
}

// Export for different environments
if (typeof window !== 'undefined') window.CPHYAgent = CPHYAgent;
if (typeof module !== 'undefined' && module.exports) module.exports = { CPHYAgent };
