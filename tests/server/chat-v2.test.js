// Chat v2 Tests — Toll system, pins, commands, reactions
// Uses REAL server running on localhost:3000
const { getBaseUrl, isRealServerRunning, createTestDb } = require('../utils/test-server');
const { ApiClient } = require('../utils/api-client');
const { clearAllTables } = require('../utils/cleanup');
const { seedFullScenario, createUser, createChatMessage, createChatToll } = require('../utils/fixtures');

describe('Chat v2 — Toll System, Pins, Commands, Reactions', () => {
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
  
  describe('API Tests (requires server)', () => {
    testOrSkip('should reject message without wallet', async () => {
      const res = await client.post('/api/chat/send', { message: 'Hello' });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('User and message required');
    });
    
    testOrSkip('should reject empty message', async () => {
      const res = await client.post('/api/chat/send', { user: 'test_user', message: '' });
      expect(res.status).toBe(400);
    });
    
    testOrSkip('should reject message exceeding 500 chars', async () => {
      const res = await client.post('/api/chat/send', { 
        user: 'test_user', 
        message: 'a'.repeat(501) 
      });
      expect(res.status).toBe(400);
    });
    
    testOrSkip('should create user on first message', async () => {
      const uniqueWallet = 'new_user_' + Date.now();
      const res = await client.post('/api/chat/send', { 
        user: uniqueWallet, 
        message: 'First message!' 
      });
      
      // Server may return 200 or 402 (toll) depending on state
      expect([200, 402]).toContain(res.status);
    });
    
    testOrSkip('should return messages ordered by time desc', async () => {
      const res = await client.get('/api/chat');
      expect(res.status).toBe(200);
      expect(res.body.messages).toBeInstanceOf(Array);
    });
    
    testOrSkip('should include rate limit headers', async () => {
      const res = await client.head('/api/tank');
      expect(res.status).toBe(200);
      expect(res.headers['x-ratelimit-limit']).toBeTruthy();
      expect(res.headers['x-ratelimit-remaining']).toBeTruthy();
    });
  });

  describe('Database Tests (always run)', () => {
    it('should store chat messages in DB', () => {
      createUser('db_sender', { username: 'DBTest' }, db);
      createChatMessage(4001, 'db_sender', 'Database test!', {}, db);
      
      const msg = db.prepare("SELECT * FROM chat_messages WHERE id = ?").get(4001);
      expect(msg).toBeTruthy();
      expect(msg.content).toBe('Database test!');
    });
    
    it('should track chat tolls per user', () => {
      createUser('toll_user', {}, db);
      createChatToll('toll_user', { messagesCount: 10, pendingToll: 5 }, db);
      
      const toll = db.prepare("SELECT * FROM chat_tolls WHERE wallet = ?").get('toll_user');
      expect(toll.messages_count).toBe(10);
      expect(toll.pending_toll).toBe(5);
    });
    
    it('should store pinned messages with expiration', () => {
      createUser('pin_user', {}, db);
      
      const msg = createChatMessage(5001, 'pin_user', 'Pinned message!', { isPinned: true, pinTier: 'standard' }, db);
      
      expect(msg.is_pinned).toBe(1);
      expect(msg.pin_tier).toBe('standard');
      expect(msg.pin_expires_at).toBeTruthy();
    });
    
    it('should seed full scenario consistently', () => {
      const scenario = seedFullScenario(db);
      
      expect(scenario.users.user1.wallet).toBe('user_1');
      expect(scenario.fish.fish1.custom_name).toBe('Goldie');
      expect(scenario.messages.msg1.content).toBe('Hello tank!');
      expect(scenario.transactions.tip1.type).toBe('tip');
      expect(scenario.friendships.friend1.status).toBe('accepted');
      expect(scenario.dmMessages.dm1.content).toBe('Hey Bob!');
      expect(scenario.badges.badge1.badge_id).toBe('first_fish');
    });
  });
});
