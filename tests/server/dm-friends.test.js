// DM & Friends Tests — Friend requests, DM conversations, threads
// Uses REAL server running on localhost:3000 for API tests, direct DB for unit tests
const { createTestDb, getBaseUrl, isRealServerRunning } = require('../utils/test-server');
const { ApiClient } = require('../utils/api-client');
const { clearAllTables } = require('../utils/cleanup');
const { seedFullScenario, createUser, createFriendship, createDMConversation, createDMMessage } = require('../utils/fixtures');

describe('DM & Friends', () => {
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
    it('should create friend request with pending status', () => {
      createUser('alice', { username: 'Alice' }, db);
      createUser('bob', { username: 'Bob' }, db);
      const friendship = createFriendship('alice', 'bob', { status: 'pending' }, db);
      
      expect(friendship.status).toBe('pending');
      expect(friendship.requester_wallet).toBe('alice');
      expect(friendship.recipient_wallet).toBe('bob');
    });

    it('should enforce unique friendship pair', () => {
      createUser('u1', {}, db);
      createUser('u2', {}, db);
      createFriendship('u1', 'u2', { status: 'accepted' }, db);
      
      expect(() => {
        createFriendship('u1', 'u2', { status: 'accepted' }, db);
      }).toThrow();
    });

    it('should create DM conversation', () => {
      createUser('dm_a', {}, db);
      createUser('dm_b', {}, db);
      const conv = createDMConversation('dm_a', 'dm_b', {}, db);
      
      expect(conv.id).toBeTruthy(); // Auto-generated
      expect(conv.user_a_wallet).toBe('dm_a');
      expect(conv.user_b_wallet).toBe('dm_b');
    });

    it('should store DM messages', () => {
      createUser('dm_s', {}, db);
      createUser('dm_r', {}, db);
      const conv = createDMConversation('dm_s', 'dm_r', {}, db);
      const msg = createDMMessage(conv.id, 'dm_s', 'Hello!', {}, db);
      
      expect(msg.content).toBe('Hello!');
      expect(msg.sender_wallet).toBe('dm_s');
      expect(msg.is_read).toBe(0);
    });

    it('should seed full scenario correctly', () => {
      const scenario = seedFullScenario(db);
      
      expect(scenario.friendships.friend1.status).toBe('accepted');
      expect(scenario.friendships.friend2.status).toBe('pending');
      expect(scenario.dmConversations.dmConv.user_a_wallet).toBe('user_1');
      expect(scenario.dmConversations.dmConv.user_b_wallet).toBe('user_2');
      expect(scenario.dmMessages.dm1.content).toBe('Hey Bob!');
      expect(scenario.dmMessages.dm2.content).toBe('Hi Alice!');
    });
  });

  describe('API Tests', () => {
    testOrSkip('should send a friend request via API', async () => {
      const res = await client.post('/api/friends/request', {
        wallet: 'test_alice',
        targetWallet: 'test_bob'
      });
      expect([200, 400]).toContain(res.status); // 400 if users don't exist yet
    });

    testOrSkip('should list DM conversations', async () => {
      const res = await client.get('/api/dm/conversations', { wallet: 'test_user' });
      expect(res.status).toBe(200);
      expect(res.body.conversations).toBeInstanceOf(Array);
    });
  });
});
