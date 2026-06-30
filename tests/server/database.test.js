// Database Schema Tests — Validate schema, indexes, constraints
const { createTestDb } = require('../utils/test-server');
const { clearAllTables } = require('../utils/cleanup');
const { seedFullScenario, createUser, createFish, createChatMessage } = require('../utils/fixtures');

describe('Database Schema', () => {
  let db;
  
  beforeAll(() => {
    db = createTestDb();
  });
  
  afterAll(() => {
    if (db) db.close();
  });
  
  beforeEach(() => {
    if (db) clearAllTables(db);
  });

  describe('Users Table', () => {
    it('should have correct columns', () => {
      const cols = db.prepare("PRAGMA table_info(users)").all();
      const names = cols.map(c => c.name);
      
      expect(names).toContain('wallet');
      expect(names).toContain('username');
      expect(names).toContain('joined_at');
      expect(names).toContain('user_number');
      expect(names).toContain('tank_coins');
      expect(names).toContain('is_admin');
      expect(names).toContain('is_banned');
      expect(names).toContain('ban_reason');
      expect(names).toContain('profile_json');
    });
    
    it('should enforce wallet as primary key', () => {
      const info = db.prepare("PRAGMA table_info(users)").all();
      const walletCol = info.find(c => c.name === 'wallet');
      expect(walletCol.pk).toBe(1);
    });
    
    it('should enforce unique usernames', () => {
      createUser('user_a', { username: 'Alice' }, db);
      
      expect(() => {
        createUser('user_b', { username: 'Alice' }, db);
      }).toThrow();
    });
    
    it('should have default values for optional fields', () => {
      const user = createUser('user_minimal', {}, db);
      
      expect(user.tank_coins).toBe(0);
      expect(user.is_admin).toBe(0);
      expect(user.is_banned).toBe(0);
      expect(user.profile_json).toBe('{}');
    });
  });

  describe('Fish Table', () => {
    it('should have correct columns', () => {
      const cols = db.prepare("PRAGMA table_info(fish)").all();
      const names = cols.map(c => c.name);
      
      expect(names).toContain('id');
      expect(names).toContain('owner_wallet');
      expect(names).toContain('name');
      expect(names).toContain('custom_name');
      expect(names).toContain('hunger');
      expect(names).toContain('health');
      expect(names).toContain('state');
      expect(names).toContain('value');
    });
    
    it('should have foreign key to users', () => {
      const fk = db.prepare("PRAGMA foreign_key_list(fish)").all();
      expect(fk.length).toBeGreaterThan(0);
      expect(fk[0].table).toBe('users');
      expect(fk[0].from).toBe('owner_wallet');
      expect(fk[0].to).toBe('wallet');
    });
    
    it('should cascade delete fish when user is deleted', () => {
      createUser('owner_1', {}, db);
      createFish('fish_1', 'owner_1', {}, db);
      
      db.prepare("DELETE FROM users WHERE wallet = ?").run('owner_1');
      
      const fish = db.prepare("SELECT * FROM fish WHERE id = ?").get('fish_1');
      expect(fish).toBeUndefined();
    });
    
    it('should default hunger to 100', () => {
      createUser('owner_2', {}, db);
      const fish = createFish('fish_2', 'owner_2', { hunger: undefined }, db);
      expect(fish.hunger).toBe(100);
    });
  });

  describe('Chat Messages Table', () => {
    it('should have correct columns', () => {
      const cols = db.prepare("PRAGMA table_info(chat_messages)").all();
      const names = cols.map(c => c.name);
      
      expect(names).toContain('id');
      expect(names).toContain('sender_wallet');
      expect(names).toContain('content');
      expect(names).toContain('is_system');
      expect(names).toContain('created_at');
      expect(names).toContain('reactions_json');
    });
    
    it('should store reactions as JSON', () => {
      createUser('msg_sender', {}, db);
      const msg = createChatMessage(1001, 'msg_sender', 'Hello!', { reactions: { '👍': ['user1', 'user2'] } }, db);
      
      expect(JSON.parse(msg.reactions_json)).toEqual({ '👍': ['user1', 'user2'] });
    });
  });

  describe('Transactions Table', () => {
    it('should support all transaction types', () => {
      const cols = db.prepare("PRAGMA table_info(transactions)").all();
      const names = cols.map(c => c.name);
      
      expect(names).toContain('type');
      expect(names).toContain('status');
      expect(names).toContain('tx_hash');
    });
  });

  describe('Indexes', () => {
    it('should have indexes on users', () => {
      const indexes = db.prepare("SELECT * FROM sqlite_master WHERE type = 'index' AND tbl_name = 'users'").all();
      const names = indexes.map(i => i.name);
      
      expect(names).toContain('idx_users_username');
      expect(names).toContain('idx_users_active');
      expect(names).toContain('idx_users_banned');
    });
    
    it('should have indexes on fish', () => {
      const indexes = db.prepare("SELECT * FROM sqlite_master WHERE type = 'index' AND tbl_name = 'fish'").all();
      const names = indexes.map(i => i.name);
      
      expect(names).toContain('idx_fish_owner');
      expect(names).toContain('idx_fish_state');
    });
    
    it('should have indexes on chat_messages', () => {
      const indexes = db.prepare("SELECT * FROM sqlite_master WHERE type = 'index' AND tbl_name = 'chat_messages'").all();
      const names = indexes.map(i => i.name);
      
      expect(names).toContain('idx_chat_time');
      expect(names).toContain('idx_chat_pinned');
    });
  });

  describe('Full-Text Search (FTS5)', () => {
    it('should have chat_search virtual table', () => {
      const tables = db.prepare("SELECT * FROM sqlite_master WHERE type = 'table' AND name = 'chat_search'").all();
      expect(tables.length).toBe(1);
      expect(tables[0].sql).toContain('fts5');
    });
    
    it('should auto-index messages via trigger', () => {
      createUser('fts_user', {}, db);
      createChatMessage(2001, 'fts_user', 'unique searchable keyword xyz', {}, db);
      
      const results = db.prepare("SELECT * FROM chat_search WHERE chat_search MATCH 'xyz'").all();
      expect(results.length).toBeGreaterThan(0);
    });
  });

  describe('Seed Data Integrity', () => {
    it('should create consistent seed data', () => {
      const scenario = seedFullScenario(db);
      
      expect(scenario.users.user1.wallet).toBe('user_1');
      expect(scenario.users.user1.username).toBe('Alice');
      expect(scenario.fish.fish1.custom_name).toBe('Goldie');
      expect(scenario.messages.msg1.content).toBe('Hello tank!');
      expect(scenario.transactions.tip1.type).toBe('tip');
      expect(scenario.friendships.friend1.status).toBe('accepted');
      expect(scenario.dmMessages.dm1.content).toBe('Hey Bob!');
      expect(scenario.badges.badge1.badge_id).toBe('first_fish');
    });
  });
});
