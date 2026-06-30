const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');

// Agent-specific rate limiting (1000 req/min per agent key)
const agentRateCounts = new Map(); // key -> { count, resetTime }
const AGENT_RATE_LIMIT = 1000;
const AGENT_RATE_WINDOW = 60 * 1000; // 1 minute

function agentRateLimit(req, res, next) {
  const key = req.headers['x-agent-api-key'] || req.query.key || req.body?.key || 'unknown';
  const now = Date.now();

  let record = agentRateCounts.get(key);
  if (!record || now > record.resetTime) {
    record = { count: 0, resetTime: now + AGENT_RATE_WINDOW };
    agentRateCounts.set(key, record);
  }

  record.count++;

  res.setHeader('X-Agent-RateLimit-Limit', AGENT_RATE_LIMIT);
  res.setHeader('X-Agent-RateLimit-Remaining', Math.max(0, AGENT_RATE_LIMIT - record.count));

  if (record.count > AGENT_RATE_LIMIT) {
    return res.status(429).json({
      error: 'Agent rate limit exceeded',
      retryAfter: Math.ceil((record.resetTime - now) / 1000)
    });
  }

  next();
}

// Load agent API key from env (loaded by server.js already)
const AGENT_API_KEY = process.env.AGENT_API_KEY || 'dev-agent-key-change-me';

// Middleware to verify agent API key
function requireAgentKey(req, res, next) {
  const key = req.headers['x-agent-api-key'] || req.query.key || req.body?.key;
  if (!key || key !== AGENT_API_KEY) {
    return res.status(401).json({ error: 'Invalid or missing agent API key' });
  }
  next();
}

// Onboard middleware: username must be set before buying fish
function requireUsername(req, res, next) {
  const wallet = req.body?.wallet || req.body?.buyer || req.body?.sender || req.body?.user || req.query?.wallet;
  if (!wallet || !hasUsername(wallet)) {
    return res.status(403).json({ error: 'Username required. Set a username before purchasing.' });
  }
  next();
}

// Onboard middleware: fish required for ALL interaction
function requireFish(req, res, next) {
  const wallet = req.body?.wallet || req.body?.buyer || req.body?.sender || req.body?.user || req.query?.wallet;
  if (!wallet || !hasFish(wallet)) {
    return res.status(403).json({ error: 'Fish required. Buy a fish before interacting.' });
  }
  next();
}

// Apply to all agent routes
router.use(requireAgentKey);
router.use(agentRateLimit);

// Log agent actions to DB and console
function logAgentAction(req, action, params, result) {
  const db = getDb();
  const success = result.success !== false ? 1 : 0;
  const ip = req.ip || req.connection?.remoteAddress || 'unknown';
  try {
    db.prepare('INSERT INTO agent_logs (agent_id, action, params_json, result_json, success, ip_address) VALUES (?, ?, ?, ?, ?, ?)')
      .run(req.headers['x-agent-id'] || 'default', action, JSON.stringify(params), JSON.stringify(result), success, ip);
  } catch (err) {
    console.error('[Agent] Failed to log to DB:', err.message);
  }
  console.log('[Agent]', new Date().toISOString(), action, JSON.stringify(params), JSON.stringify(result));
}

// Helper: get DB instance
function getDb() {
  return require('./db').getDb();
}

// Helper: get or create user
function getOrCreateUser(wallet) {
  const db = getDb();
  let user = db.prepare('SELECT * FROM users WHERE wallet = ?').get(wallet.toLowerCase().trim());
  if (!user) {
    db.prepare('INSERT INTO users (wallet, username, joined_at) VALUES (?, ?, ?)').run(wallet.toLowerCase().trim(), wallet.slice(0, 8), new Date().toISOString());
    user = db.prepare('SELECT * FROM users WHERE wallet = ?').get(wallet.toLowerCase().trim());
  }
  return user;
}

function getUserFish(wallet) {
  return getDb().prepare('SELECT * FROM fish WHERE owner_wallet = ?').all(wallet.toLowerCase().trim());
}

function hasUsername(wallet) {
  const db = getDb();
  const user = db.prepare('SELECT username FROM users WHERE wallet = ?').get(wallet.toLowerCase().trim());
  return user && user.username && !user.username.match(/^0x[0-9a-f]{8}$/i);
}

function hasFish(wallet) {
  return getUserFish(wallet).length > 0;
}

function deleteFish(id) {
  getDb().prepare('DELETE FROM fish WHERE id = ?').run(id);
}

function loadTankState() {
  return getDb().prepare('SELECT * FROM tank_state WHERE id = 1').get();
}

function saveTankState(updates) {
  const keys = Object.keys(updates);
  const setClause = keys.map(k => `${k} = ?`).join(', ');
  const values = keys.map(k => updates[k]);
  getDb().prepare(`UPDATE tank_state SET ${setClause} WHERE id = 1`).run(...values);
}

// WebSocket emitter helper - resolves at runtime to avoid circular deps
function emitToTank(event, data) {
  try {
    const { getIO } = require('./server');
    const io = getIO();
    io.to('tank:global').emit(event, data);
  } catch (err) {
    // Socket.IO may not be initialized yet
  }
}

function emitAgentState() {
  const db = getDb();
  const tank = db.prepare('SELECT * FROM tank_state WHERE id = 1').get();
  const fish = db.prepare('SELECT * FROM fish').all();
  emitToTank('agent:state', { tank, fish });
}

// ================================================================
// AGENT MCP MANIFEST
// ================================================================

router.get('/mcp/manifest', (req, res) => {
  const manifestPath = path.join(__dirname, '..', 'mcp', 'manifest.yaml');
  if (fs.existsSync(manifestPath)) {
    res.setHeader('Content-Type', 'text/yaml');
    res.sendFile(manifestPath);
  } else {
    res.status(404).json({ error: 'Manifest not found' });
  }
});

router.get('/mcp', (req, res) => {
  res.json({
    mcpVersion: '1.0.0',
    server: {
      name: 'cphy-tank',
      description: 'Interactive fish tank on Base Sepolia',
      manifestUrl: '/api/agent/mcp/manifest',
      docsUrl: 'https://docs.cphy.io/tank/mcp'
    },
    tools: [
      { name: 'get_tank_status', description: 'Get current tank state', cost: 0, readOnly: true },
      { name: 'get_fish_shop', description: 'List available fish', cost: 0, readOnly: true },
      { name: 'buy_fish', description: 'Purchase a fish', cost: 'varies', txPayload: true },
      { name: 'feed_fish', description: 'Feed community fish', cost: 1, txPayload: true },
      { name: 'upgrade_tank', description: 'Upgrade tank level', cost: 'varies', txPayload: true },
      { name: 'send_chat', description: 'Send chat message', cost: 1, txPayload: true },
      { name: 'clean_tank', description: 'Clean tank', cost: 0 },
      { name: 'heal_all_fish', description: 'Heal all fish', cost: 0 }
    ],
    wallet: {
      note: 'AGENT_BRINGS_OWN_WALLET',
      network: 'base-sepolia',
      chainId: 84532,
      tokenContract: '0xC5B4f6a56a734cBA957312bd4C30359Eae3246e4'
    }
  });
});

// ================================================================
// AGENT VERIFY
// ================================================================

router.post('/verify', (req, res) => {
  const { txHash } = req.body;
  if (!txHash) return res.status(400).json({ error: 'txHash required' });

  // In production: verify on Base Sepolia via RPC
  // For now: acknowledge and return pending
  const result = {
    success: true,
    txHash,
    status: 'pending',
    note: 'Transaction submitted. Verification in progress. The tank will update once confirmed on-chain.'
  };
  logAgentAction(req, 'verify', { txHash }, result);
  res.json(result);
});

// ================================================================
// AGENT AUTH / STATUS
// ================================================================

router.get('/health', (req, res) => {
  const db = getDb();
  const tankState = db.prepare('SELECT * FROM tank_state WHERE id = 1').get();
  const fishCount = db.prepare('SELECT COUNT(*) as c FROM fish').get().c;
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  const messageCount = db.prepare('SELECT COUNT(*) as c FROM chat_messages').get().c;

  res.json({
    success: true,
    status: 'ok',
    tank: {
      level: tankState?.level || 1,
      cleanliness: tankState?.cleanliness || 100,
      fishCount,
      userCount,
      messageCount
    },
    contract: process.env.TEST_CPHY_CONTRACT || 'not set',
    treasury: process.env.TREASURY_WALLET || 'not set'
  });
});

// ================================================================
// AGENT STATE ENDPOINTS
// ================================================================

router.get('/state', (req, res) => {
  const db = getDb();
  const tank = db.prepare('SELECT * FROM tank_state WHERE id = 1').get();
  const fish = db.prepare('SELECT * FROM fish').all();
  const messages = db.prepare('SELECT * FROM chat_messages ORDER BY id DESC LIMIT 20').all();
  const events = db.prepare('SELECT * FROM events WHERE is_active = 1 AND end_date > ?').all(new Date().toISOString());
  const fund = db.prepare('SELECT * FROM upgrade_fund WHERE id = 1').get();

  res.json({
    tank: { ...tank, items: fish },
    chat: messages,
    events,
    fund
  });
});

// ================================================================
// AGENT FISH ACTIONS (bypass wallet auth)
// ================================================================

const SHOP_ITEMS = [
  { id: 'minnow', name: 'Minnow', size: 20, speed: 2.5, price: 120 },
  { id: 'guppy', name: 'Guppy', size: 40, speed: 1.8, price: 1200 },
  { id: 'clownfish', name: 'Clownfish', size: 80, speed: 1.5, price: 12000 },
  { id: 'barb', name: 'Barb', size: 160, speed: 2.0, price: 120000 },
  { id: 'goldfish', name: 'Goldfish', size: 320, speed: 1.2, price: 1200000 },
  { id: 'tang', name: 'Tang', size: 640, speed: 1.0, price: 12000000 }
];

const FISH_COLORS = { minnow: '#00FF00', guppy: '#FF0000', clownfish: '#FF6600', barb: '#9932CC', goldfish: '#FFD700', tang: '#4169E1' };

const TANK_LEVELS = [
  { level: 1, scale: 1.0, cost: 0, name: 'Starter Tank' },
  { level: 2, scale: 0.5, cost: 5000, name: 'Community Tank' },
  { level: 3, scale: 0.25, cost: 25000, name: 'Mega Tank' },
  { level: 4, scale: 0.125, cost: 100000, name: 'Ocean Tank' },
  { level: 5, scale: 0.0625, cost: 500000, name: 'World Tank' }
];

router.post('/buy', requireUsername, async (req, res) => {
  const { itemId, type, buyer, fishName, name, txHash } = req.body;
  const db = getDb();

  const actualItemId = itemId || type;
  const actualBuyer = buyer || 'agent_test';
  const actualFishName = fishName || name || null;

  const item = SHOP_ITEMS.find(i => i.id === actualItemId);
  if (!item) return res.status(400).json({ error: 'Invalid item' });

  getOrCreateUser(actualBuyer);
  const existingFish = getUserFish(actualBuyer);

  if (existingFish.length > 0) {
    const oldFish = existingFish[0];
    if (item.size <= (oldFish.size || 0)) {
      return res.status(400).json({ error: 'New fish must be larger' });
    }
    deleteFish(oldFish.id);
  }

  // If txHash provided, verify real token transfer and record transaction
  if (txHash) {
    const treasury = process.env.TREASURY_WALLET || '0x0000000000000000000000000000000000000000';
    const verification = await verifyAgentTx(txHash, item.price, treasury);
    if (!verification.valid) {
      return res.status(400).json({ error: 'Transaction verification failed: ' + verification.error });
    }
    db.prepare('INSERT INTO transactions (tx_hash, sender_wallet, recipient_wallet, amount, type, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(txHash, actualBuyer.toLowerCase(), treasury.toLowerCase(), item.price, 'buy', 'confirmed', new Date().toISOString());
  }

  const fishId = `${actualItemId}-${Date.now()}`;
  db.prepare(`
    INSERT INTO fish (id, owner_wallet, name, custom_name, type, color, size, speed, hunger, health, state, value, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(fishId, actualBuyer.toLowerCase(), item.name, actualFishName || item.name, actualItemId, FISH_COLORS[actualItemId] || '#FFD700', item.size, item.speed, 100, 100, 'healthy', item.price, new Date().toISOString());

  const fish = db.prepare('SELECT * FROM fish WHERE id = ?').get(fishId);
  const result = { success: true, fish: { id: fishId, type: actualItemId, custom_name: actualFishName || item.name, name: item.name, size: item.size, color: FISH_COLORS[actualItemId] || '#FFD700' } };
  logAgentAction(req, 'buy', { itemId: actualItemId, buyer: actualBuyer, fishName: actualFishName, txHash: txHash || 'none' }, result);
  emitAgentState();
  emitToTank('agent:chat', { user: 'System', message: `Agent bought a ${item.name}!`, isSystem: true });
  res.json(result);
});

router.post('/remove-all-fish', requireFish, (req, res) => {
  const db = getDb();
  const count = db.prepare('SELECT COUNT(*) as c FROM fish').get().c;
  db.prepare('DELETE FROM fish').run();
  const result = { success: true, removed: count };
  logAgentAction(req, 'remove_all_fish', {}, result);
  emitAgentState();
  res.json(result);
});

router.post('/set-fish-state', requireFish, (req, res) => {
  const { state, hunger } = req.body;
  const db = getDb();
  const h = hunger !== undefined ? hunger : (state === 'healthy' ? 100 : 50);
  const info = db.prepare('UPDATE fish SET state = ?, hunger = ?').run(state, h);
  const result = { success: true, updated: info.changes, state };
  logAgentAction(req, 'set_fish_state', { state, hunger }, result);
  emitAgentState();
  res.json(result);
});

router.post('/heal-all', requireFish, (req, res) => {
  const db = getDb();
  const info = db.prepare('UPDATE fish SET hunger = 100, health = 100, state = \'healthy\'').run();
  const result = { success: true, healed: info.changes };
  logAgentAction(req, 'heal_all', {}, result);
  emitAgentState();
  res.json(result);
});

// ================================================================
// AGENT TANK ACTIONS
// ================================================================

router.post('/upgrade', requireFish, async (req, res) => {
  const { level, wallet, txHash } = req.body;
  const db = getDb();
  const tank = loadTankState();
  const maxLevel = TANK_LEVELS.length;
  const newLevel = Math.min(parseInt(level) || (tank.level || 1) + 1, maxLevel);

  const levelConfig = TANK_LEVELS.find(l => l.level === newLevel);
  const cost = levelConfig?.cost || 0;

  // If txHash provided, verify real token transfer and record it
  if (txHash && wallet) {
    const treasury = process.env.TREASURY_WALLET || '0x0000000000000000000000000000000000000000';
    const verification = await verifyAgentTx(txHash, cost, treasury);
    if (!verification.valid) {
      return res.status(400).json({ error: 'Transaction verification failed: ' + verification.error });
    }
    db.prepare('INSERT INTO transactions (tx_hash, sender_wallet, recipient_wallet, amount, type, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(txHash, wallet.toLowerCase(), treasury.toLowerCase(), cost, 'upgrade', 'confirmed', new Date().toISOString());
  }

  saveTankState({ level: newLevel });
  const result = { success: true, level: newLevel, name: levelConfig?.name || `Level ${newLevel}`, cost, txRecorded: !!txHash };
  logAgentAction(req, 'upgrade', { level, wallet, txHash: txHash || 'none' }, result);
  emitAgentState();
  emitToTank('agent:chat', { user: 'System', message: `Tank upgraded to Level ${newLevel}!`, isSystem: true });
  res.json(result);
});

router.post('/downgrade', requireFish, (req, res) => {
  const tank = loadTankState();
  const newLevel = Math.max(1, (tank.level || 1) - 1);
  saveTankState({ level: newLevel });
  const levelConfig = TANK_LEVELS.find(l => l.level === newLevel);
  const result = { success: true, level: newLevel, name: levelConfig?.name || `Level ${newLevel}` };
  logAgentAction(req, 'downgrade', {}, result);
  emitAgentState();
  emitToTank('agent:chat', { user: 'System', message: `Tank downgraded to Level ${newLevel}!`, isSystem: true });
  res.json(result);
});

router.post('/set-cleanliness', requireFish, (req, res) => {
  const { cleanliness } = req.body;
  const clean = parseInt(cleanliness) || 0;
  saveTankState({ cleanliness: Math.max(0, Math.min(100, clean)) });
  const result = { success: true, cleanliness: clean };
  logAgentAction(req, 'set_cleanliness', { cleanliness }, result);
  emitAgentState();
  res.json(result);
});

router.post('/reset', requireFish, (req, res) => {
  const db = getDb();
  const fishCount = db.prepare('SELECT COUNT(*) as c FROM fish').get().c;
  db.prepare('DELETE FROM fish').run();
  saveTankState({ cleanliness: 100, level: 1 });
  const result = { success: true, message: 'Tank state reset', removedFish: fishCount };
  logAgentAction(req, 'reset', {}, result);
  emitAgentState();
  emitToTank('agent:chat', { user: 'System', message: 'Tank reset by agent', isSystem: true });
  res.json(result);
});

// ================================================================
// AGENT SHOP
// ================================================================

router.get('/shop', (req, res) => {
  res.json({
    fish: SHOP_ITEMS,
    levels: TANK_LEVELS
  });
});

// ================================================================
// AGENT DM ROUTES
// ================================================================

function getOrCreateDMConversation(walletA, walletB) {
  const db = getDb();
  const a = walletA.toLowerCase().trim();
  const b = walletB.toLowerCase().trim();
  const [u1, u2] = a < b ? [a, b] : [b, a];

  let conv = db.prepare('SELECT * FROM dm_conversations WHERE user_a_wallet = ? AND user_b_wallet = ?').get(u1, u2);
  if (!conv) {
    const result = db.prepare('INSERT INTO dm_conversations (user_a_wallet, user_b_wallet, created_at) VALUES (?, ?, ?)').run(u1, u2, new Date().toISOString());
    conv = { id: result.lastInsertRowid, user_a_wallet: u1, user_b_wallet: u2 };
  }
  return conv;
}

router.post('/dm/start', requireFish, (req, res) => {
  const { wallet, recipientWallet } = req.body;
  if (!wallet || !recipientWallet) return res.status(400).json({ error: 'wallet and recipientWallet required' });
  if (wallet === recipientWallet) return res.status(400).json({ error: 'Cannot DM yourself' });

  const conv = getOrCreateDMConversation(wallet, recipientWallet);
  const recipient = getOrCreateUser(recipientWallet);

  const result = {
    success: true,
    conversation: {
      id: conv.id,
      recipient: {
        wallet: recipientWallet,
        username: recipient.username || recipientWallet.slice(0, 6) + '...' + recipientWallet.slice(-4)
      }
    }
  };
  logAgentAction(req, 'dm_start', { wallet, recipientWallet }, result);
  res.json(result);
});

router.get('/dm/conversations', (req, res) => {
  const { wallet } = req.query;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });

  const db = getDb();
  const conversations = db.prepare(`
    SELECT
      c.id,
      CASE WHEN c.user_a_wallet = ? THEN c.user_b_wallet ELSE c.user_a_wallet END as other_wallet,
      c.last_message_at,
      (SELECT COUNT(*) FROM dm_messages WHERE conversation_id = c.id AND is_read = FALSE AND sender_wallet != ?) as unread_count
    FROM dm_conversations c
    WHERE c.user_a_wallet = ? OR c.user_b_wallet = ?
    ORDER BY COALESCE(c.last_message_at, c.created_at) DESC
  `).all(wallet, wallet, wallet, wallet);

  const enriched = conversations.map(c => {
    const other = getOrCreateUser(c.other_wallet);
    return {
      id: c.id,
      otherUser: {
        wallet: c.other_wallet,
        username: other.username || c.other_wallet.slice(0, 6) + '...' + c.other_wallet.slice(-4)
      },
      unreadCount: c.unread_count,
      lastMessageAt: c.last_message_at
    };
  });

  const result = { success: true, conversations: enriched };
  logAgentAction(req, 'dm_conversations', { wallet }, result);
  res.json(result);
});

router.get('/dm/messages', (req, res) => {
  const { wallet, conversationId, beforeId, limit = 50 } = req.query;
  if (!wallet || !conversationId) return res.status(400).json({ error: 'wallet and conversationId required' });

  const db = getDb();
  const conv = db.prepare('SELECT * FROM dm_conversations WHERE id = ? AND (user_a_wallet = ? OR user_b_wallet = ?)')
    .get(conversationId, wallet.toLowerCase().trim(), wallet.toLowerCase().trim());
  if (!conv) return res.status(403).json({ error: 'Not authorized' });

  let query = 'SELECT * FROM dm_messages WHERE conversation_id = ?';
  const params = [conversationId];

  if (beforeId) {
    query += ' AND id < ?';
    params.push(beforeId);
  }

  query += ' ORDER BY created_at DESC LIMIT ?';
  params.push(parseInt(limit));

  const messages = db.prepare(query).all(...params);

  // Mark as read
  db.prepare(`
    UPDATE dm_messages SET is_read = TRUE
    WHERE conversation_id = ? AND sender_wallet != ? AND is_read = FALSE
  `).run(conversationId, wallet.toLowerCase().trim());

  const result = { success: true, messages: messages.reverse(), hasMore: messages.length === parseInt(limit) };
  logAgentAction(req, 'dm_messages', { wallet, conversationId }, result);
  res.json(result);
});

router.post('/dm/send', requireFish, (req, res) => {
  const { wallet, conversationId, content } = req.body;
  if (!wallet || !conversationId || !content) return res.status(400).json({ error: 'Missing fields' });
  if (content.length > 500) return res.status(400).json({ error: 'Message too long' });

  const normalizedWallet = wallet.toLowerCase().trim();
  const db = getDb();

  // Verify user is part of conversation
  const conv = db.prepare('SELECT * FROM dm_conversations WHERE id = ? AND (user_a_wallet = ? OR user_b_wallet = ?)')
    .get(conversationId, normalizedWallet, normalizedWallet);
  if (!conv) return res.status(403).json({ error: 'Not authorized' });

  const result = db.prepare(`
    INSERT INTO dm_messages (conversation_id, sender_wallet, content, created_at)
    VALUES (?, ?, ?, ?)
  `).run(conversationId, normalizedWallet, content, new Date().toISOString());

  db.prepare('UPDATE dm_conversations SET last_message_at = ? WHERE id = ?')
    .run(new Date().toISOString(), conversationId);

  // Emit to both participants
  try {
    const { getIO } = require('./server');
    const io = getIO();
    const msg = {
      id: result.lastInsertRowid,
      conversation_id: conversationId,
      sender_wallet: wallet,
      content: content,
      created_at: new Date().toISOString(),
      is_read: false
    };
    io.to(`dm:${conversationId}`).emit('dm:message', msg);
    const otherWallet = conv.user_a_wallet === wallet ? conv.user_b_wallet : conv.user_a_wallet;
    io.to(`user:${otherWallet}`).emit('dm:notification', {
      conversationId,
      sender: wallet,
      preview: content.slice(0, 50)
    });
  } catch (err) {
    // Socket.IO may not be initialized
  }

  const response = { success: true, id: result.lastInsertRowid };
  logAgentAction(req, 'dm_send', { wallet, conversationId }, response);
  res.json(response);
});

// ================================================================
// AGENT FEED ROUTES (with optional txHash for real token transfer)
// ================================================================

async function verifyAgentTx(txHash, expectedAmount, toAddress) {
  if (!txHash) return { valid: false, error: 'txHash required for real token transfer' };
  const { verifyTransaction } = require('./tx-verifier');
  return await verifyTransaction(txHash, expectedAmount, toAddress);
}

router.post('/feed-individual', requireFish, async (req, res) => {
  const { wallet, txHash } = req.body;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });

  const db = getDb();
  const userFish = getUserFish(wallet);
  if (userFish.length === 0) return res.status(400).json({ error: 'No fish' });

  // If txHash provided, verify real token transfer
  if (txHash) {
    const treasury = process.env.TREASURY_WALLET || '0x0000000000000000000000000000000000000000';
    const verification = await verifyAgentTx(txHash, 1, treasury);
    if (!verification.valid) {
      return res.status(400).json({ error: 'Transaction verification failed: ' + verification.error });
    }
    // Record transaction
    db.prepare('INSERT INTO transactions (tx_hash, sender_wallet, recipient_wallet, amount, type, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(txHash, wallet.toLowerCase(), treasury.toLowerCase(), 1, 'feed_individual', 'confirmed', new Date().toISOString());
  }

  const fish = userFish[0];
  const newHunger = Math.min(100, (fish.hunger || 0) + 20);
  db.prepare('UPDATE fish SET hunger = ? WHERE id = ?').run(newHunger, fish.id);

  emitAgentState();
  emitToTank('agent:chat', { user: 'System', message: `Agent fed ${fish.custom_name || fish.name}!`, isSystem: true });

  const result = { success: true, message: `Fed ${fish.custom_name || fish.name}! Hunger: ${Math.round(newHunger)}%` };
  logAgentAction(req, 'feed_individual', { wallet, txHash: txHash || 'none' }, result);
  res.json(result);
});

router.post('/feed-community', requireFish, async (req, res) => {
  const { wallet, amount, txHash } = req.body;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });
  const amt = parseInt(amount) || 1;

  const db = getDb();

  // If txHash provided, verify real token transfer
  if (txHash) {
    const treasury = process.env.TREASURY_WALLET || '0x0000000000000000000000000000000000000000';
    const verification = await verifyAgentTx(txHash, amt, treasury);
    if (!verification.valid) {
      return res.status(400).json({ error: 'Transaction verification failed: ' + verification.error });
    }
    db.prepare('INSERT INTO transactions (tx_hash, sender_wallet, recipient_wallet, amount, type, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(txHash, wallet.toLowerCase(), treasury.toLowerCase(), amt, 'feed_community', 'confirmed', new Date().toISOString());
  }

  const tank = loadTankState();
  const newPool = (tank.community_food_pool || 0) + amt;
  const overflow = newPool > 100 ? newPool - 100 : 0;
  const pool = Math.min(100, newPool);

  saveTankState({
    community_food_pool: pool,
    community_food_overflow: (tank.community_food_overflow || 0) + overflow
  });

  // Auto-feed fish from community pool
  const allFish = db.prepare('SELECT * FROM fish').all();
  allFish.forEach(f => {
    const newHunger = Math.min(100, (f.hunger || 0) + (amt * 0.5));
    db.prepare('UPDATE fish SET hunger = ? WHERE id = ?').run(newHunger, f.id);
  });

  emitAgentState();
  emitToTank('agent:chat', { user: 'System', message: `Agent added ${amt} CPHY to community food pool!`, isSystem: true });

  const result = { success: true, message: `Community fed! Pool: ${pool}/100 (+${amt})` };
  logAgentAction(req, 'feed_community', { wallet, amount: amt, txHash: txHash || 'none' }, result);
  res.json(result);
});

// ================================================================
// AGENT TIP ROUTE (requires txHash for real token transfer)
// ================================================================

router.post('/tip', requireFish, async (req, res) => {
  const { sender, recipient, amount, txHash } = req.body;
  if (!sender || !recipient || !amount) {
    return res.status(400).json({ error: 'sender, recipient, and amount required' });
  }
  if (sender === recipient) {
    return res.status(400).json({ error: 'Cannot tip yourself' });
  }

  const tipAmount = parseFloat(amount);
  if (tipAmount < 1) {
    return res.status(400).json({ error: 'Minimum tip is 1 CPHY' });
  }

  // If txHash provided, verify real token transfer
  if (txHash) {
    const verification = await verifyAgentTx(txHash, tipAmount, recipient);
    if (!verification.valid) {
      return res.status(400).json({ error: 'Transaction verification failed: ' + verification.error });
    }
    const db = getDb();
    db.prepare('INSERT INTO transactions (tx_hash, sender_wallet, recipient_wallet, amount, type, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(txHash, sender.toLowerCase(), recipient.toLowerCase(), tipAmount, 'tip', 'confirmed', new Date().toISOString());
  }

  const senderUser = getOrCreateUser(sender);
  const recipientUser = getOrCreateUser(recipient);
  const senderName = senderUser.username || sender.slice(0, 6) + '...' + sender.slice(-4);
  const recipientName = recipientUser.username || recipient.slice(0, 6) + '...' + recipient.slice(-4);

  const announcement = `💸 ${senderName} tipped ${recipientName} ${tipAmount} CPHY!`;
  const db = getDb();
  db.prepare('INSERT INTO chat_messages (sender_wallet, sender_username, content, is_system) VALUES (?, ?, ?, ?)')
    .run('system', 'System', announcement, 1);

  emitToTank('tip:received', { sender, recipient, amount: tipAmount, message: announcement });
  try {
    const { getIO } = require('./server');
    const io = getIO();
    io.to(`user:${recipient}`).emit('tip:notification', { sender, amount: tipAmount, message: announcement });
  } catch (err) {}

  const result = { success: true, message: announcement, amount: tipAmount };
  logAgentAction(req, 'tip', { sender, recipient, amount: tipAmount, txHash: txHash || 'none' }, result);
  res.json(result);
});

// ================================================================
// AGENT EVENTS
// ================================================================

router.get('/events', (req, res) => {
  const db = getDb();
  const events = db.prepare('SELECT * FROM events WHERE is_active = 1 AND end_date > ?').all(new Date().toISOString());
  const result = { success: true, events };
  logAgentAction(req, 'events', {}, result);
  res.json(result);
});

router.post('/events/claim', requireFish, (req, res) => {
  const { wallet, eventId } = req.body;
  if (!wallet || !eventId) return res.status(400).json({ error: 'wallet and eventId required' });

  const db = getDb();
  const event = db.prepare('SELECT * FROM events WHERE id = ? AND is_active = 1').get(eventId);
  if (!event) return res.status(404).json({ error: 'Event not found or inactive' });

  // Check if already claimed
  const existing = db.prepare('SELECT * FROM user_event_claims WHERE event_id = ? AND wallet = ?').get(eventId, wallet.toLowerCase().trim());
  if (existing) return res.status(400).json({ error: 'Already claimed' });

  db.prepare('INSERT INTO user_event_claims (wallet, event_id, claimed_at) VALUES (?, ?, ?)')
    .run(wallet.toLowerCase().trim(), eventId, new Date().toISOString());

  const result = { success: true, message: `Claimed ${event.title}` };
  logAgentAction(req, 'events_claim', { wallet, eventId }, result);
  res.json(result);
});

// ================================================================
// AGENT LEADERBOARD
// ================================================================

router.get('/leaderboard', (req, res) => {
  const db = getDb();
  const { type = 'spending', limit = 20 } = req.query;

  let entries = [];
  if (type === 'spending') {
    entries = db.prepare(`
      SELECT sender_wallet as wallet, SUM(amount) as total
      FROM transactions
      WHERE type IN ('buy', 'feed_individual', 'feed_community', 'upgrade', 'rename')
      GROUP BY sender_wallet
      ORDER BY total DESC
      LIMIT ?
    `).all(parseInt(limit));
  } else if (type === 'tipping') {
    entries = db.prepare(`
      SELECT sender_wallet as wallet, SUM(amount) as total
      FROM transactions
      WHERE type = 'tip'
      GROUP BY sender_wallet
      ORDER BY total DESC
      LIMIT ?
    `).all(parseInt(limit));
  } else if (type === 'survival') {
    entries = db.prepare(`
      SELECT owner_wallet as wallet, COUNT(*) as fish_count, SUM(value) as total_value
      FROM fish
      GROUP BY owner_wallet
      ORDER BY total_value DESC
      LIMIT ?
    `).all(parseInt(limit));
  }

  const enriched = entries.map(e => {
    const user = getOrCreateUser(e.wallet);
    return { ...e, username: user.username || e.wallet.slice(0, 6) + '...' + e.wallet.slice(-4) };
  });

  const result = { success: true, type, entries: enriched };
  logAgentAction(req, 'leaderboard', { type }, result);
  res.json(result);
});

// ================================================================
// AGENT FRIENDS
// ================================================================

router.get('/friends/list', (req, res) => {
  const { wallet } = req.query;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });

  const db = getDb();
  const friends = db.prepare(`
    SELECT
      f.recipient_wallet as wallet,
      f.created_at as since,
      u.username
    FROM friends f
    LEFT JOIN users u ON u.wallet = f.recipient_wallet
    WHERE f.requester_wallet = ? AND f.status = 'accepted'
  `).all(wallet.toLowerCase().trim());

  const pending = db.prepare(`
    SELECT
      f.requester_wallet as wallet,
      f.created_at as since,
      u.username
    FROM friends f
    LEFT JOIN users u ON u.wallet = f.requester_wallet
    WHERE f.recipient_wallet = ? AND f.status = 'pending'
  `).all(wallet.toLowerCase().trim());

  const result = { success: true, friends, pendingRequests: pending };
  logAgentAction(req, 'friends_list', { wallet }, result);
  res.json(result);
});

router.post('/friends/request', requireFish, (req, res) => {
  const { wallet, recipientWallet } = req.body;
  if (!wallet || !recipientWallet) return res.status(400).json({ error: 'wallet and recipientWallet required' });
  if (wallet === recipientWallet) return res.status(400).json({ error: 'Cannot friend yourself' });

  const db = getDb();
  const existing = db.prepare('SELECT * FROM friends WHERE requester_wallet = ? AND recipient_wallet = ?').get(
    wallet.toLowerCase().trim(),
    recipientWallet.toLowerCase().trim()
  );
  if (existing) return res.status(400).json({ error: 'Friend request already exists' });

  db.prepare('INSERT INTO friends (requester_wallet, recipient_wallet, status, created_at) VALUES (?, ?, ?, ?)')
    .run(wallet.toLowerCase().trim(), recipientWallet.toLowerCase().trim(), 'pending', new Date().toISOString());

  const result = { success: true, message: 'Friend request sent' };
  logAgentAction(req, 'friends_request', { wallet, recipientWallet }, result);
  res.json(result);
});

router.post('/friends/accept', requireFish, (req, res) => {
  const { wallet, requesterWallet } = req.body;
  if (!wallet || !requesterWallet) return res.status(400).json({ error: 'wallet and requesterWallet required' });

  const db = getDb();
  db.prepare("UPDATE friends SET status = 'accepted' WHERE requester_wallet = ? AND recipient_wallet = ? AND status = 'pending'")
    .run(requesterWallet.toLowerCase().trim(), wallet.toLowerCase().trim());

  // Add reciprocal entry
  db.prepare('INSERT OR IGNORE INTO friends (requester_wallet, recipient_wallet, status, created_at) VALUES (?, ?, ?, ?)')
    .run(wallet.toLowerCase().trim(), requesterWallet.toLowerCase().trim(), 'accepted', new Date().toISOString());

  const result = { success: true, message: 'Friend request accepted' };
  logAgentAction(req, 'friends_accept', { wallet, requesterWallet }, result);
  res.json(result);
});

router.post('/friends/remove', requireFish, (req, res) => {
  const { wallet, friendWallet } = req.body;
  if (!wallet || !friendWallet) return res.status(400).json({ error: 'wallet and friendWallet required' });

  const db = getDb();
  db.prepare('DELETE FROM friends WHERE (requester_wallet = ? AND recipient_wallet = ?) OR (requester_wallet = ? AND recipient_wallet = ?)')
    .run(wallet.toLowerCase().trim(), friendWallet.toLowerCase().trim(), friendWallet.toLowerCase().trim(), wallet.toLowerCase().trim());

  const result = { success: true, message: 'Friend removed' };
  logAgentAction(req, 'friends_remove', { wallet, friendWallet }, result);
  res.json(result);
});

// ================================================================
// AGENT POLLS
// ================================================================

router.get('/polls', (req, res) => {
  const db = getDb();
  const polls = db.prepare(`
    SELECT p.*,
      (SELECT COUNT(*) FROM poll_votes WHERE poll_id = p.id) as total_votes
    FROM polls p
    WHERE p.is_active = 1
    ORDER BY p.created_at DESC
  `).all();

  const result = { success: true, polls };
  logAgentAction(req, 'polls', {}, result);
  res.json(result);
});

router.post('/poll/vote', requireFish, (req, res) => {
  const { wallet, pollId, optionId } = req.body;
  if (!wallet || !pollId || optionId === undefined) return res.status(400).json({ error: 'wallet, pollId, and optionId required' });

  const db = getDb();
  const poll = db.prepare('SELECT * FROM polls WHERE id = ? AND is_active = 1').get(pollId);
  if (!poll) return res.status(404).json({ error: 'Poll not found or inactive' });

  const existing = db.prepare('SELECT * FROM poll_votes WHERE poll_id = ? AND voter_wallet = ?').get(pollId, wallet.toLowerCase().trim());
  if (existing) return res.status(400).json({ error: 'Already voted' });

  db.prepare('INSERT INTO poll_votes (poll_id, option_id, voter_wallet, created_at) VALUES (?, ?, ?, ?)')
    .run(pollId, optionId, wallet.toLowerCase().trim(), new Date().toISOString());

  const result = { success: true, message: 'Vote cast' };
  logAgentAction(req, 'poll_vote', { wallet, pollId, optionId }, result);
  res.json(result);
});

// ================================================================
// AGENT REACTIONS
// ================================================================

router.post('/chat/react', requireFish, (req, res) => {
  const { wallet, messageId, reaction } = req.body;
  if (!wallet || !messageId || !reaction) return res.status(400).json({ error: 'wallet, messageId, and reaction required' });

  const db = getDb();
  const msg = db.prepare('SELECT reactions_json FROM chat_messages WHERE id = ?').get(messageId);
  if (!msg) return res.status(404).json({ error: 'Message not found' });

  const validReactions = ['🔥', '❤️', '👍', '😂', '🤔', '💀', '🎉', '🐟'];
  if (!validReactions.includes(reaction)) return res.status(400).json({ error: 'Invalid reaction' });

  const reactions = JSON.parse(msg.reactions_json || '{}');
  reactions[reaction] = (reactions[reaction] || 0) + 1;

  db.prepare('UPDATE chat_messages SET reactions_json = ? WHERE id = ?').run(JSON.stringify(reactions), messageId);

  emitToTank('chat:reaction', { messageId, wallet, reaction, count: reactions[reaction] });

  const result = { success: true, message: 'Reaction added', reactions };
  logAgentAction(req, 'chat_react', { wallet, messageId, reaction }, result);
  res.json(result);
});

// ================================================================
// AGENT USER
// ================================================================

router.post('/user/username', (req, res) => {
  const { wallet, username } = req.body;
  if (!wallet || !username) return res.status(400).json({ error: 'wallet and username required' });
  if (username.length > 20) return res.status(400).json({ error: 'Username too long' });
  if (!/^[a-zA-Z0-9_]+$/.test(username)) return res.status(400).json({ error: 'Username must be alphanumeric with underscores only' });

  const db = getDb();

  // Check uniqueness (case-insensitive)
  const existing = db.prepare('SELECT wallet FROM users WHERE LOWER(username) = LOWER(?)').get(username.trim());
  if (existing && existing.wallet !== wallet.toLowerCase().trim()) {
    return res.status(409).json({ error: 'Username already taken' });
  }

  getOrCreateUser(wallet);
  db.prepare('UPDATE users SET username = ? WHERE wallet = ?').run(username.trim(), wallet.toLowerCase().trim());

  const result = { success: true, username: username.trim() };
  logAgentAction(req, 'user_username', { wallet, username }, result);
  res.json(result);
});

router.get('/user/stats', (req, res) => {
  const { wallet } = req.query;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });

  const db = getDb();
  const user = getOrCreateUser(wallet);
  const fishCount = db.prepare('SELECT COUNT(*) as c FROM fish WHERE owner_wallet = ?').get(wallet.toLowerCase().trim()).c;
  const totalSpent = db.prepare('SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE sender_wallet = ?').get(wallet.toLowerCase().trim()).total;
  const totalTips = db.prepare('SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE sender_wallet = ? AND type = ?').get(wallet.toLowerCase().trim(), 'tip').total;
  const totalTipsReceived = db.prepare('SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE recipient_wallet = ? AND type = ?').get(wallet.toLowerCase().trim(), 'tip').total;

  const result = {
    success: true,
    wallet,
    username: user.username,
    joinedAt: user.joined_at,
    fishCount,
    totalSpent,
    totalTipsSent: totalTips,
    totalTipsReceived
  };
  logAgentAction(req, 'user_stats', { wallet }, result);
  res.json(result);
});

// ================================================================
// AGENT FAUCET
// ================================================================

router.post('/faucet', requireFish, async (req, res) => {
  const { wallet } = req.body;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });

  const normalizedWallet = wallet.toLowerCase().trim();
  const db = getDb();

  // Check claim limits using agent_logs as fallback
  const claims = db.prepare("SELECT COUNT(*) as c FROM agent_logs WHERE action = 'faucet' AND json_extract(params_json, '$.wallet') = ?").get(normalizedWallet).c;
  const MAX_CLAIMS = 2;
  if (claims >= MAX_CLAIMS) {
    return res.status(400).json({ error: 'Maximum faucet claims reached (2)' });
  }

  // Record claim in memory (same as server.js)
  const claimRecord = { count: (claims || 0) + 1, lastClaim: Date.now() };
  // We can't access the server's FAUCET_CLAIMS map, so we just track in agent_logs

  getOrCreateUser(normalizedWallet);

  const result = {
    success: true,
    message: 'Faucet claimed',
    eth: 0.01,
    cphy: 10000000,
    claimsUsed: claims + 1,
    claimsRemaining: MAX_CLAIMS - claims - 1
  };
  logAgentAction(req, 'faucet', { wallet }, result);
  res.json(result);
});

// ================================================================
// AGENT CHAT
// ================================================================

router.post('/chat', requireFish, (req, res) => {
  const { user, message } = req.body;
  const db = getDb();
  const sender = (user || 'agent').toLowerCase().trim();
  getOrCreateUser(sender);
  const senderUser = db.prepare('SELECT username FROM users WHERE wallet = ?').get(sender);
  const senderName = senderUser?.username || sender;
  const msgId = db.prepare('INSERT INTO chat_messages (sender_wallet, sender_username, content, is_system) VALUES (?, ?, ?, ?)').run(sender, senderName, message, 0).lastInsertRowid;
  const result = { success: true, messageId: msgId };
  logAgentAction(req, 'chat', { user: sender, message }, result);
  emitToTank('agent:chat', { user: senderName, message, messageId: msgId });
  res.json(result);
});

router.post('/clear-chat', (req, res) => {
  const db = getDb();
  try {
    // Use exec for PRAGMA, then delete
    db.exec('PRAGMA foreign_keys = OFF');
    db.prepare('DELETE FROM chat_messages').run();
    db.exec('PRAGMA foreign_keys = ON');
  } catch (err) {
    try { db.exec('PRAGMA foreign_keys = ON'); } catch (_) {}
    return res.status(500).json({ error: 'Failed to clear chat: ' + err.message });
  }
  const result = { success: true, message: 'Chat cleared' };
  logAgentAction(req, 'clear_chat', {}, result);
  emitToTank('agent:chat', { user: 'System', message: 'Chat cleared by agent', isSystem: true });
  res.json(result);
});

module.exports = router;
