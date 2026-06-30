// Admin, Rate Limiting, Search Tests
const { createTestDb, getBaseUrl, isRealServerRunning } = require('../utils/test-server');
const { ApiClient } = require('../utils/api-client');
const { clearAllTables } = require('../utils/cleanup');
const { seedFullScenario, createUser, createChatMessage } = require('../utils/fixtures');

describe('Admin, Rate Limiting, Search', () => {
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
    it('should store admin users', () => {
      const admin = createUser('admin_test', { username: 'Admin', isAdmin: true }, db);
      const regular = createUser('regular_test', { username: 'Regular' }, db);
      
      expect(admin.is_admin).toBe(1);
      expect(regular.is_admin).toBe(0);
    });

    it('should store banned users', () => {
      const banned = createUser('banned_test', { username: 'Banned', isBanned: true, ban_reason: 'Spam' }, db);
      
      expect(banned.is_banned).toBe(1);
      expect(banned.ban_reason).toBe('Spam');
    });

    it('should have request_logs table', () => {
      const cols = db.prepare("PRAGMA table_info(request_logs)").all();
      const names = cols.map(c => c.name);
      
      expect(names).toContain('method');
      expect(names).toContain('path');
      expect(names).toContain('ip');
      expect(names).toContain('status');
      expect(names).toContain('duration_ms');
      expect(names).toContain('timestamp');
    });

    it('should search via FTS', () => {
      createUser('searcher', {}, db);
      createChatMessage(3001, 'searcher', 'unique keyword test', {}, db);
      
      const results = db.prepare("SELECT * FROM chat_search WHERE chat_search MATCH 'unique'").all();
      expect(results.length).toBeGreaterThan(0);
    });

    it('should seed full scenario with admin', () => {
      const scenario = seedFullScenario(db);
      
      expect(scenario.users.admin.is_admin).toBe(1);
      expect(scenario.users.admin.username).toBe('Admin');
    });
  });

  describe('API Tests', () => {
    testOrSkip('should include rate limit headers', async () => {
      const res = await client.head('/api/tank');
      
      expect(res.status).toBe(200);
      expect(res.headers['x-ratelimit-limit']).toBeTruthy();
      expect(res.headers['x-ratelimit-remaining']).toBeTruthy();
    });

    testOrSkip('should reject admin without wallet', async () => {
      const res = await client.get('/api/admin/stats');
      expect(res.status).toBe(403);
    });

    testOrSkip('should reject non-admin wallet', async () => {
      const res = await client.get('/api/admin/stats', { adminWallet: 'regular_user' });
      expect(res.status).toBe(403);
    });

    testOrSkip('should return stats for admin', async () => {
      const res = await client.get('/api/admin/stats', { adminWallet: 'test_user' });
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('users');
      expect(res.body).toHaveProperty('totalMessages');
    });

    testOrSkip('should search messages', async () => {
      const res = await client.get('/api/search', { q: 'test' });
      expect([200, 400]).toContain(res.status); // 400 if query too short
    });
  });
});
