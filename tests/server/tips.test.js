// Tips & Economy Tests — Tipping, leaderboard, tip history
const { createTestDb, getBaseUrl, isRealServerRunning } = require('../utils/test-server');
const { ApiClient } = require('../utils/api-client');
const { clearAllTables } = require('../utils/cleanup');
const { seedFullScenario, createUser, createTransaction } = require('../utils/fixtures');

describe('Tips & Economy', () => {
  let client, db;
  let serverRunning = false;

  beforeAll(async () => {
    serverRunning = await isRealServerRunning();
    if (!serverRunning) {
      console.warn('⚠️ Real server not running on localhost:3000 — skipping API tests');
    }
    client = new ApiClient(getBaseUrl());
    db = createTestDb();
  });

  afterAll(() => {
    if (db) db.close();
  });

  beforeEach(() => {
    if (db) clearAllTables(db);
  });

  const testOrSkip = (name, fn) => {
    return it(name, async () => {
      if (!serverRunning) {
        console.warn('⚠️ Server not running — skipping test');
        return;
      }
      await fn();
    });
  };

  describe('Database Tests', () => {
    it('should store tip transactions', () => {
      createUser('tipper', {}, db);
      createUser('tippee', {}, db);
      const tip = createTransaction('tip_1', 'tipper', 'tippee', 50, 'tip', { status: 'confirmed' }, db);
      
      expect(tip.type).toBe('tip');
      expect(tip.amount).toBe(50);
      expect(tip.sender_wallet).toBe('tipper');
      expect(tip.recipient_wallet).toBe('tippee');
      expect(tip.status).toBe('confirmed');
    });

    it('should track multiple transaction types', () => {
      createUser('tx_user', {}, db);
      createTransaction('buy_1', 'tx_user', 'system', 100, 'buy', { status: 'confirmed' }, db);
      createTransaction('tip_1', 'tx_user', 'other', 25, 'tip', { status: 'confirmed' }, db);
      createTransaction('sell_1', 'tx_user', 'buyer', 200, 'sell', { status: 'confirmed' }, db);
      
      const all = db.prepare("SELECT * FROM transactions WHERE sender_wallet = ?").all('tx_user');
      expect(all.length).toBe(3);
      const types = all.map(t => t.type);
      expect(types).toContain('buy');
      expect(types).toContain('tip');
      expect(types).toContain('sell');
    });

    it('should seed full scenario with tips', () => {
      const scenario = seedFullScenario(db);
      
      expect(scenario.transactions.tip1.type).toBe('tip');
      expect(scenario.transactions.tip1.amount).toBe(50);
      expect(scenario.transactions.tip1.sender_wallet).toBe('user_1');
      expect(scenario.transactions.tip1.recipient_wallet).toBe('user_2');
    });
  });

  describe('API Tests', () => {
    testOrSkip('should return tip history', async () => {
      const res = await client.get('/api/tip/history', { wallet: 'test_user' });
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('sent');
      expect(res.body).toHaveProperty('received');
      expect(res.body).toHaveProperty('net');
    });

    testOrSkip('should return leaderboard', async () => {
      const res = await client.get('/api/leaderboard', { type: 'topTippers' });
      expect(res.status).toBe(200);
      expect(res.body).toBeInstanceOf(Array);
    });
  });
});
