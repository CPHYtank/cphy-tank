// WebSocket Tests — Socket.IO events, auth, rooms, real-time messaging
const { getBaseUrl, isRealServerRunning, createTestDb } = require('../utils/test-server');
const { WSClient } = require('../utils/ws-client');
const { ApiClient } = require('../utils/api-client');
const { clearAllTables } = require('../utils/cleanup');
const { createUser, createDMConversation } = require('../utils/fixtures');

describe('WebSockets', () => {
  let client, db;
  let ws1, ws2;

  beforeAll(async () => {
    const serverRunning = await isRealServerRunning();
    if (!serverRunning) {
      console.warn('⚠️ Real server not running — WebSocket tests will be skipped');
    }
    client = new ApiClient(getBaseUrl());
    db = createTestDb();
  });

  afterAll(() => {
    if (db) db.close();
  });

  afterEach(() => {
    if (ws1) { ws1.disconnect(); ws1 = null; }
    if (ws2) { ws2.disconnect(); ws2 = null; }
  });

  beforeEach(() => {
    if (db) clearAllTables(db);
  });

  it('should connect via WebSocket', async () => {
    ws1 = new WSClient(getBaseUrl());
    await ws1.connect();
    expect(ws1.connected).toBe(true);
    expect(ws1.socket.id).toBeTruthy();
  });

  it('should authenticate with wallet', async () => {
    createUser('ws_user', {}, db);
    ws1 = new WSClient(getBaseUrl());
    await ws1.connect();
    const result = await ws1.authenticate('ws_user');
    expect(result.success).toBe(true);
  });

  it('should receive chat message in real-time', async () => {
    createUser('ws_chat_1', {}, db);
    createUser('ws_chat_2', {}, db);
    
    ws1 = new WSClient(getBaseUrl());
    await ws1.connect();
    await ws1.authenticate('ws_chat_1');
    
    ws2 = new WSClient(getBaseUrl());
    await ws2.connect();
    await ws2.authenticate('ws_chat_2');
    
    // Send a message via REST API
    await client.post('/api/chat/send', {
      user: 'ws_chat_1',
      message: 'Real-time test!'
    });
    
    await new Promise(r => setTimeout(r, 300));
    
    expect(ws1.hasEvent('chat:message') || ws2.hasEvent('chat:message')).toBe(true);
  });

  it('should handle disconnect gracefully', async () => {
    ws1 = new WSClient(getBaseUrl());
    await ws1.connect();
    expect(ws1.connected).toBe(true);
    ws1.disconnect();
    expect(ws1.connected).toBe(false);
    expect(ws1.socket).toBe(null);
  });
});
