// Integration Tests — Full user journey v2
const { createTestDb, getBaseUrl, isRealServerRunning } = require('../utils/test-server');
const { ApiClient } = require('../utils/api-client');
const { clearAllTables } = require('../utils/cleanup');
const { createUser, createFish, createDMConversation, createDMMessage, createFriendship } = require('../utils/fixtures');

describe('Integration — Full v2 Lifecycle', () => {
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

  describe('Database Integration', () => {
    it('should complete full lifecycle in database', () => {
      const wallet = 'lifecycle_user';
      
      // 1. Create user
      const user = createUser(wallet, { username: 'Lifecycle', tankCoins: 1000 }, db);
      expect(user.wallet).toBe(wallet);
      
      // 2. Buy fish
      const fish = createFish('lf_1', wallet, { name: 'Goldie', customName: 'Goldie', value: 100 }, db);
      expect(fish.owner_wallet).toBe(wallet);
      expect(fish.custom_name).toBe('Goldie');
      
      // 3. Add chat toll
      const toll = db.prepare("INSERT INTO chat_tolls (wallet, messages_count, toll_paid, pending_toll) VALUES (?, ?, ?, ?)").run(wallet, 5, 5, 3);
      expect(toll.changes).toBe(1);
      
      // 4. Create transaction (auto-generate id)
      const txResult = db.prepare("INSERT INTO transactions (tx_hash, sender_wallet, recipient_wallet, amount, type, status) VALUES (?, ?, ?, ?, ?, ?)").run('0xabc', wallet, 'system', 100, 'buy', 'confirmed');
      expect(txResult.changes).toBe(1);
      
      // 5. Verify all data exists
      const userCheck = db.prepare("SELECT * FROM users WHERE wallet = ?").get(wallet);
      const fishCheck = db.prepare("SELECT * FROM fish WHERE owner_wallet = ?").get(wallet);
      const txCheck = db.prepare("SELECT * FROM transactions WHERE tx_hash = ?").get('0xabc');
      
      expect(userCheck).toBeTruthy();
      expect(fishCheck).toBeTruthy();
      expect(txCheck).toBeTruthy();
    });

    it('should handle social interaction flow', () => {
      // 1. Create users
      const alice = createUser('lf_alice', { username: 'Alice' }, db);
      const bob = createUser('lf_bob', { username: 'Bob' }, db);
      
      // 2. Send friend request
      createFriendship('lf_alice', 'lf_bob', { status: 'pending' }, db);
      
      // 3. Accept
      db.prepare("UPDATE friends SET status = ? WHERE requester_wallet = ? AND recipient_wallet = ?").run('accepted', 'lf_alice', 'lf_bob');
      
      // 4. Create DM
      const dmConv = createDMConversation('lf_alice', 'lf_bob', {}, db);
      
      // 5. Exchange messages
      createDMMessage(dmConv.id, 'lf_alice', 'Hey Bob!', {}, db);
      createDMMessage(dmConv.id, 'lf_bob', 'Hi Alice!', {}, db);
      
      // 6. Verify
      const friendship = db.prepare("SELECT * FROM friends WHERE requester_wallet = ? AND recipient_wallet = ?").get('lf_alice', 'lf_bob');
      const messages = db.prepare("SELECT * FROM dm_messages WHERE conversation_id = ?").all(dmConv.id);
      
      expect(friendship.status).toBe('accepted');
      expect(messages.length).toBe(2);
    });

    it('should handle admin moderation flow', () => {
      const admin = createUser('lf_admin', { isAdmin: true }, db);
      const spammer = createUser('lf_spammer', {}, db);
      
      // Ban user
      db.prepare("UPDATE users SET is_banned = ?, ban_reason = ? WHERE wallet = ?").run(1, 'Spam', 'lf_spammer');
      
      const banned = db.prepare("SELECT * FROM users WHERE wallet = ?").get('lf_spammer');
      expect(banned.is_banned).toBe(1);
      expect(banned.ban_reason).toBe('Spam');
      
      // Unban
      db.prepare("UPDATE users SET is_banned = ?, ban_reason = ? WHERE wallet = ?").run(0, null, 'lf_spammer');
      
      const unbanned = db.prepare("SELECT * FROM users WHERE wallet = ?").get('lf_spammer');
      expect(unbanned.is_banned).toBe(0);
    });
  });

  describe('API Integration', () => {
    testOrSkip('should return tank state', async () => {
      const res = await client.get('/api/tank');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('level');
      expect(res.body).toHaveProperty('cleanliness');
    });

    testOrSkip('should return chat messages', async () => {
      const res = await client.get('/api/chat');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('messages');
    });

    testOrSkip('should return leaderboard', async () => {
      const res = await client.get('/api/leaderboard');
      expect(res.status).toBe(200);
      expect(res.body).toBeInstanceOf(Array);
    });
  });
});
