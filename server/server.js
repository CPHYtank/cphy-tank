const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { ethers } = require('ethers');

// Load .env file manually (dotenv not installed)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  envContent.split('\n').forEach(line => {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      const value = match[2].trim();
      if (key && value && !process.env[key]) {
        process.env[key] = value;
      }
    }
  });
}

// Database
const { getDb, initSchema } = require('./db');
const db = getDb();
initSchema(); // Ensure schema exists

// Schema migration: add chat_credits column if missing
try {
  const hasChatCredits = db.prepare("PRAGMA table_info(users)").all().some(col => col.name === 'chat_credits');
  if (!hasChatCredits) {
    db.prepare('ALTER TABLE users ADD COLUMN chat_credits INTEGER DEFAULT 0').run();
    console.log('✅ Migrated: added chat_credits column to users');
  }

  // Schema migration: add style_json and media_url columns if missing
  const cols = db.prepare("PRAGMA table_info(chat_messages)").all();
  const hasStyleJson = cols.some(col => col.name === 'style_json');
  const hasMediaUrl = cols.some(col => col.name === 'media_url');
  if (!hasStyleJson) {
    db.prepare('ALTER TABLE chat_messages ADD COLUMN style_json TEXT DEFAULT "{}"').run();
    console.log('✅ Migrated: added style_json column to chat_messages');
  }
  if (!hasMediaUrl) {
    db.prepare('ALTER TABLE chat_messages ADD COLUMN media_url TEXT').run();
    console.log('✅ Migrated: added media_url column to chat_messages');
  }
} catch (err) {
  console.log('Schema migration check (chat_credits):', err.message);
}

// TX verification
const { verifyTransaction, checkTokenBalance, TOKEN_CONFIG } = require('./tx-verifier');

// Dev test mode: allow bypassing tx verification and admin checks
const DEV_TEST_ENABLED = process.env.DEV_TEST_ENABLED === 'true';
if (DEV_TEST_ENABLED) {
  console.log('⚠️ DEV TEST MODE ENABLED: x-dev-test header bypasses tx verification and admin auth');
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// File uploads
const multer = require('multer');
const uploadDir = path.join(__dirname, '..', 'public', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, unique + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif/;
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = file.mimetype;
    if (allowed.test(ext) && allowed.test(mime)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, and GIF files are allowed'));
    }
  }
});

// Serve uploads statically
app.use('/uploads', express.static(uploadDir));

// Agent routes (must be before static middleware)
const agentRoutes = require('./agent-routes');
app.use('/api/agent', agentRoutes);

// Health endpoint (for monitoring)
app.get('/api/health', async (req, res) => {
  const tank = loadTankState();
  const fishCount = db.prepare('SELECT COUNT(*) as c FROM fish').get().c;
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  const messageCount = db.prepare('SELECT COUNT(*) as c FROM chat_messages').get().c;
  const price = await fetchCoinGeckoPrice();

  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    server: { uptime: process.uptime(), memory: process.memoryUsage() },
    tank: {
      level: tank?.level || 1,
      cleanliness: tank?.cleanliness || 100,
      fishCount,
      userCount,
      messageCount
    },
    contract: {
      address: process.env.TEST_CPHY_CONTRACT || 'not set',
      treasury: process.env.TREASURY_WALLET || 'not set'
    },
    price: {
      cphyUsd: price.price,
      change24h: price.change
    }
  });
});

// Disable caching for static files during development
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});

// Rate limiting and request logging (defined later but hoisted)
app.use(rateLimitMiddleware);
app.use(requestLogger);

// Serve static frontend
app.use(express.static(path.join(__dirname, '..', 'public')));

// External link click warning page
app.get('/redirect', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'redirect.html'));
});

// Treasury and Faucet wallets (same wallet for testnet)
const TREASURY_WALLET = process.env.TREASURY_WALLET || '0x0000000000000000000000000000000000000000';
const FAUCET_WALLET_PRIVATE_KEY = process.env.FAUCET_WALLET_PRIVATE_KEY;

// Faucet config: 10M tCPHY + 0.01 ETH per claim, max 2 per wallet
const FAUCET_AMOUNT_CPHY = parseInt(process.env.FAUCET_AMOUNT_CPHY) || 10000000;
const FAUCET_AMOUNT_ETH = parseFloat(process.env.FAUCET_AMOUNT_ETH) || 0.01;
const MAX_FAUCET_CLAIMS = 2;
const FAUCET_CLAIMS = new Map(); // wallet -> { count, lastClaim }

// Token gating
const MIN_CPHY_FOR_ACCESS = 100;

// CPHY token configuration - Testnet (Sepolia)
const CPHY_CONFIG = {
  address: process.env.TEST_CPHY_CONTRACT || '0x0000000000000000000000000000000000000000',
  chainId: 84532,
  rpc: 'https://sepolia.base.org',
  decimals: 18
};

const TANK_CONFIG = {
  baseWidth: 800,
  baseHeight: 400,
  levels: [
    { level: 1, scale: 1.0, cost: 0, name: 'Starter Tank' },
    { level: 2, scale: 0.5, cost: 12000, name: 'Community Tank' },
    { level: 3, scale: 0.25, cost: 120000, name: 'Mega Tank' },
    { level: 4, scale: 0.125, cost: 1200000, name: 'Ocean Tank' },
    { level: 5, scale: 0.0625, cost: 12000000, name: 'World Tank' }
  ]
};

// Shop items
const SHOP_ITEMS = {
  fish: [
    { id: 'minnow', name: 'Minnow', price: 120, color: '#32CD32', type: 'fish', speed: 2.5, size: 20 },
    { id: 'guppy', name: 'Guppy', price: 1200, color: '#DC143C', type: 'fish', speed: 1.8, size: 40 },
    { id: 'clownfish', name: 'Clownfish', price: 12000, color: '#FFA500', type: 'fish', speed: 1.5, size: 80 },
    { id: 'barb', name: 'Barb', price: 120000, color: '#9370DB', type: 'fish', speed: 2.0, size: 160 },
    { id: 'goldfish', name: 'Goldfish', price: 1200000, color: '#FFD700', type: 'fish', speed: 1.2, size: 320 },
    { id: 'tang', name: 'Tang', price: 12000000, color: '#4169E1', type: 'fish', speed: 1.0, size: 640 }
  ],
  food: [
    { id: 'food_1', name: 'Snack', price: 1, color: '#D2691E', type: 'food' },
    { id: 'food_10', name: 'Meal', price: 10, color: '#8B4513', type: 'food' },
    { id: 'food_100', name: 'Feast', price: 100, color: '#FF6347', type: 'food' },
    { id: 'food_1000', name: 'Banquet', price: 1000, color: '#DC143C', type: 'food' }
  ],
  tank: [
    { id: 'tank_10', name: 'Small Fund', price: 10, color: '#4682B4', type: 'tank' },
    { id: 'tank_100', name: 'Medium Fund', price: 100, color: '#5F9EA0', type: 'tank' },
    { id: 'tank_1000', name: 'Large Fund', price: 1000, color: '#191970', type: 'tank' }
  ]
};

// ================================================================
// DATABASE HELPERS
// ================================================================

function getOrCreateUser(wallet) {
  const normalized = wallet.toLowerCase().trim();
  let user = db.prepare('SELECT * FROM users WHERE wallet = ?').get(normalized);
  if (!user) {
    const count = db.prepare('SELECT COUNT(*) as c FROM users').get();
    const userNumber = count.c + 1;
    db.prepare('INSERT INTO users (wallet, user_number, joined_at, profile_json) VALUES (?, ?, ?, ?)')
      .run(normalized, userNumber, new Date().toISOString(), '{}');
    user = db.prepare('SELECT * FROM users WHERE wallet = ?').get(normalized);
  }
  return user;
}

function getUserFish(wallet) {
  return db.prepare('SELECT * FROM fish WHERE owner_wallet = ?').all(wallet.toLowerCase().trim());
}

function hasUsername(wallet) {
  const user = db.prepare('SELECT username FROM users WHERE wallet = ?').get(wallet.toLowerCase().trim());
  return user && user.username && !user.username.match(/^0x[0-9a-f]{8}$/i);
}

function hasFish(wallet) {
  return getUserFish(wallet).length > 0;
}

function loadTankState() {
  return db.prepare('SELECT * FROM tank_state WHERE id = 1').get();
}

function saveTankState(updates) {
  const keys = Object.keys(updates);
  const setClause = keys.map(k => `${k} = ?`).join(', ');
  const values = keys.map(k => updates[k]);
  db.prepare(`UPDATE tank_state SET ${setClause} WHERE id = 1`).run(...values);
}

function broadcastTankUpdate() {
  if (!io) return;
  const tank = loadTankState();
  const fish = getAllFish();
  io.to('tank:global').emit('tank:update', {
    ...tank,
    tankLevel: tank.level,
    items: fish,
    lastCleanlinessUpdate: tank.last_cleanliness_update,
    lastStateUpdate: tank.last_state_update,
    communityFoodPool: tank.community_food_pool,
    communityFoodOverflow: tank.community_food_overflow,
    createdAt: tank.created_at
  });
}

function getUserFish(wallet) {
  return db.prepare('SELECT * FROM fish WHERE owner_wallet = ?').all(wallet.toLowerCase());
}

function getAllFish() {
  return db.prepare('SELECT * FROM fish').all();
}

function insertFish(fish) {
  db.prepare(`
    INSERT INTO fish (id, owner_wallet, name, custom_name, type, color, size, speed, hunger, health, state, created_at, value)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    fish.instanceId || `${fish.type}-${Date.now()}`,
    fish.buyer.toLowerCase().trim(),  // Normalize to match users table
    fish.name || fish.type,
    fish.customName || null,
    fish.type,
    fish.color,
    fish.size,
    fish.speed,
    fish.hunger ?? 100,
    fish.health ?? 100,
    fish.state || 'healthy',
    fish.purchasedAt || new Date().toISOString(),
    fish.price || 0
  );
}

function updateFish(fishId, updates) {
  const keys = Object.keys(updates);
  const setClause = keys.map(k => `${k} = ?`).join(', ');
  const values = keys.map(k => updates[k]);
  db.prepare(`UPDATE fish SET ${setClause} WHERE id = ?`).run(...values, fishId);
}

function deleteFish(fishId) {
  const result = db.prepare('DELETE FROM fish WHERE id = ?').run(fishId);
  console.log('[deleteFish] Deleted', result.changes, 'fish:', fishId);
  return result.changes > 0;
}

function addChatMessage(wallet, username, content, isSystem = false, messageType = null, styleJson = '{}', mediaUrl = null) {
  // Auto-lookup username from users table for non-system messages
  let resolvedUsername = username;
  if (!isSystem && wallet !== 'system') {
    const user = db.prepare('SELECT username FROM users WHERE wallet = ?').get(wallet.toLowerCase().trim());
    resolvedUsername = user?.username || username || wallet;
  }
  const result = db.prepare(`
    INSERT INTO chat_messages (sender_wallet, sender_username, content, is_system, message_type, style_json, media_url, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(wallet, resolvedUsername, content, isSystem ? 1 : 0, messageType, styleJson, mediaUrl, new Date().toISOString());
  return result.lastInsertRowid;
}

// Ensure username uniqueness
function initUsernameConstraint() {
  try {
    db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(LOWER(username))').run();
    console.log('✅ Username uniqueness constraint ensured');
  } catch (err) {
    console.log('Username constraint init (may already exist):', err.message);
  }
}
initUsernameConstraint();

function getChatMessages(limit = 100, beforeId = null) {
  let query = 'SELECT * FROM chat_messages WHERE is_pinned = FALSE';
  const params = [];
  if (beforeId) {
    query += ' AND id < ?';
    params.push(beforeId);
  }
  query += ' ORDER BY created_at DESC LIMIT ?';
  params.push(limit);
  return db.prepare(query).all(...params);
}

function getPinnedMessages() {
  const now = new Date().toISOString();
  return db.prepare(`
    SELECT * FROM chat_messages
    WHERE is_pinned = TRUE AND (pin_expires_at IS NULL OR pin_expires_at > ?)
    ORDER BY CASE pin_tier WHEN 'premium' THEN 1 ELSE 2 END, created_at DESC
  `).get(now);
}

// ═══════════════════════════════════════════════════════
// POLL HELPERS
// ═══════════════════════════════════════════════════════

function createPoll(creatorWallet, question, options, expiresAt = null) {
  const user = getOrCreateUser(creatorWallet);
  const msgId = addChatMessage(creatorWallet, user.username || creatorWallet, question, false, 'poll');
  
  const pollResult = db.prepare(`
    INSERT INTO polls (message_id, creator_wallet, question, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(msgId, creatorWallet, question, expiresAt);
  const pollId = pollResult.lastInsertRowid;
  
  options.forEach((opt, i) => {
    db.prepare(`
      INSERT INTO poll_options (poll_id, option_text, sort_order)
      VALUES (?, ?, ?)
    `).run(pollId, opt, i);
  });
  
  return { pollId, messageId: msgId };
}

function getPollByMessageId(messageId) {
  const poll = db.prepare('SELECT * FROM polls WHERE message_id = ?').get(messageId);
  if (!poll) return null;
  
  const options = db.prepare('SELECT * FROM poll_options WHERE poll_id = ? ORDER BY sort_order').all(poll.id);
  const votes = db.prepare('SELECT option_id, COUNT(*) as count FROM poll_votes WHERE poll_id = ? GROUP BY option_id').all(poll.id);
  const totalVotes = db.prepare('SELECT COUNT(*) as count FROM poll_votes WHERE poll_id = ?').get(poll.id).count;
  
  // Check if expired
  const isExpired = poll.expires_at && new Date(poll.expires_at) < new Date();
  if (isExpired && poll.is_active) {
    db.prepare('UPDATE polls SET is_active = FALSE WHERE id = ?').run(poll.id);
    poll.is_active = false;
  }
  
  return { ...poll, options, votes, totalVotes };
}

function getPollResults(pollId, wallet = null) {
  const poll = db.prepare('SELECT * FROM polls WHERE id = ?').get(pollId);
  if (!poll) return null;
  
  // Check if expired
  const isExpired = poll.expires_at && new Date(poll.expires_at) < new Date();
  if (isExpired && poll.is_active) {
    db.prepare('UPDATE polls SET is_active = FALSE WHERE id = ?').run(pollId);
    poll.is_active = false;
  }
  
  const options = db.prepare('SELECT * FROM poll_options WHERE poll_id = ? ORDER BY sort_order').all(pollId);
  const votes = db.prepare(`
    SELECT option_id, COUNT(*) as count 
    FROM poll_votes 
    WHERE poll_id = ? 
    GROUP BY option_id
  `).all(pollId);
  const totalVotes = db.prepare('SELECT COUNT(*) as count FROM poll_votes WHERE poll_id = ?').get(pollId).count;
  
  // Check if current user voted
  const hasVoted = wallet ? db.prepare('SELECT 1 FROM poll_votes WHERE poll_id = ? AND voter_wallet = ?').get(pollId, wallet.toLowerCase().trim()) : null;
  
  return { poll_id: pollId, is_active: poll.is_active, expires_at: poll.expires_at, options, votes, totalVotes, hasVoted: !!hasVoted };
}

function hasUserVoted(pollId, wallet) {
  const row = db.prepare('SELECT 1 FROM poll_votes WHERE poll_id = ? AND voter_wallet = ?').get(pollId, wallet);
  return !!row;
}

function castVote(pollId, optionId, voterWallet) {
  // Check if already voted
  if (hasUserVoted(pollId, voterWallet)) {
    return { error: 'Already voted' };
  }
  
  // Check if poll is active
  const poll = db.prepare('SELECT * FROM polls WHERE id = ?').get(pollId);
  if (!poll || !poll.is_active) {
    return { error: 'Poll is not active' };
  }
  if (poll.expires_at && new Date(poll.expires_at) < new Date()) {
    db.prepare('UPDATE polls SET is_active = FALSE WHERE id = ?').run(pollId);
    return { error: 'Poll has expired' };
  }
  
  db.prepare(`
    INSERT INTO poll_votes (poll_id, option_id, voter_wallet)
    VALUES (?, ?, ?)
  `).run(pollId, optionId, voterWallet);
  
  return { success: true };
}

function getPollMessages(limit = 100) {
  return db.prepare(`
    SELECT cm.* FROM chat_messages cm
    JOIN polls p ON cm.id = p.message_id
    WHERE cm.is_system = FALSE
    ORDER BY cm.created_at DESC
    LIMIT ?
  `).all(limit);
}

function recordTransaction(txHash, sender, recipient, amount, type, status = 'confirmed', metadata = {}) {
  db.prepare(`
    INSERT OR IGNORE INTO transactions (tx_hash, sender_wallet, recipient_wallet, amount, type, status, metadata_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(txHash, sender, recipient, amount, type, status, JSON.stringify(metadata));
}

function isTxSpent(txHash) {
  const row = db.prepare('SELECT 1 FROM spent_txs WHERE tx_hash = ?').get(txHash);
  return !!row;
}

function markTxSpent(txHash, wallet, type) {
  db.prepare('INSERT OR IGNORE INTO spent_txs (tx_hash, wallet, type) VALUES (?, ?, ?)')
    .run(txHash, wallet, type);
}

function getSpending(buyer) {
  const row = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total FROM transactions
    WHERE sender_wallet = ? AND status = 'confirmed'
  `).get(buyer);
  return row.total;
}

// ================================================================
// BADGES
// ================================================================

const BADGE_DEFS = {
  first_fish: { name: '🐣 First Fish', check: (s) => s.fishBought >= 1 },
  founding_member: { name: '🌟 Founding Fish', check: (s, uc) => uc <= 100 },
  whale_come_aboard: { name: '🐋 Whale Come Aboard', check: (s) => s.biggestFishBought >= 1 },
  icebreaker: { name: '💬 Icebreaker', check: (s) => s.messages >= 1 },
  lead_janitor: { name: '🧹 Lead Janitor', check: (s) => s.cleanSeconds >= 1 },
  feeder_1: { name: '🥉 Well Fed I', track: 'feeds', threshold: 1 },
  feeder_2: { name: '🥈 Well Fed II', track: 'feeds', threshold: 10 },
  feeder_3: { name: '🥇 Well Fed III', track: 'feeds', threshold: 100 },
  chatter_1: { name: '🥉 Gossip Guppy I', track: 'messages', threshold: 100 },
  chatter_2: { name: '🥈 Gossip Guppy II', track: 'messages', threshold: 1000 },
  chatter_3: { name: '🥇 Gossip Guppy III', track: 'messages', threshold: 10000 },
  feeder_deep_1: { name: '🥉 Feeder of the Deep I', track: 'communityFood', threshold: 100 },
  feeder_deep_2: { name: '🥈 Feeder of the Deep II', track: 'communityFood', threshold: 10000 },
  feeder_deep_3: { name: '🥇 Feeder of the Deep III', track: 'communityFood', threshold: 100000 },
  survivor_1: { name: '🥉 Still Swimming I', track: 'aliveStreakDays', threshold: 7 },
  survivor_2: { name: '🥈 Still Swimming II', track: 'aliveStreakDays', threshold: 30 },
  survivor_3: { name: '🥇 Still Swimming III', track: 'aliveStreakDays', threshold: 90 },
  algae_1: { name: '🥉 Algae Assassin I', track: 'cleanSeconds', threshold: 60 },
  algae_2: { name: '🥈 Algae Assassin II', track: 'cleanSeconds', threshold: 600 },
  algae_3: { name: '🥇 Algae Assassin III', track: 'cleanSeconds', threshold: 6000 },
  tycoon_1: { name: '🥉 Tank Tycoon I', track: 'totalSpent', threshold: 10000 },
  tycoon_2: { name: '🥈 Tank Tycoon II', track: 'totalSpent', threshold: 100000 },
  tycoon_3: { name: '🥇 Tank Tycoon III', track: 'totalSpent', threshold: 1000000 },
  event_hunter: { name: '🎉 Event Hunter', check: (s) => s.eventsJoined >= 1 }
};

function checkBadges(wallet, action, context = {}) {
  const user = getOrCreateUser(wallet);
  const profile = JSON.parse(user.profile_json || '{}');
  const stats = profile.stats || {};
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;

  // Update stats based on action
  if (!profile.stats) profile.stats = {};
  const s = profile.stats;

  switch (action) {
    case 'buy_fish':
      s.fishBought = (s.fishBought || 0) + 1;
      if (context.isBiggest) s.biggestFishBought = (s.biggestFishBought || 0) + 1;
      s.totalSpent = (s.totalSpent || 0) + (context.amount || 0);
      break;
    case 'feed_individual':
      s.feeds = (s.feeds || 0) + 1;
      s.totalSpent = (s.totalSpent || 0) + 1;
      break;
    case 'feed_community':
      s.communityFood = (s.communityFood || 0) + (context.amount || 0);
      s.totalSpent = (s.totalSpent || 0) + (context.amount || 0);
      break;
    case 'chat':
      s.messages = (s.messages || 0) + 1;
      break;
    case 'clean':
      s.cleanSeconds = (s.cleanSeconds || 0) + (context.amount || 0);
      break;
    case 'spend':
      s.totalSpent = (s.totalSpent || 0) + (context.amount || 0);
      break;
    case 'claim_event':
      s.eventsJoined = (s.eventsJoined || 0) + 1;
      break;
  }

  // Check for new badges
  const newBadges = [];
  const earned = db.prepare('SELECT badge_id FROM user_badges WHERE wallet = ?').all(wallet).map(r => r.badge_id);

  for (const [badgeId, def] of Object.entries(BADGE_DEFS)) {
    if (earned.includes(badgeId)) continue;
    let earnedBadge = false;
    if (def.check) {
      earnedBadge = def.check(s, userCount);
    } else if (def.track && def.threshold) {
      earnedBadge = (s[def.track] || 0) >= def.threshold;
    }
    if (earnedBadge) {
      db.prepare('INSERT INTO user_badges (wallet, badge_id) VALUES (?, ?)').run(wallet, badgeId);
      newBadges.push({ id: badgeId, name: def.name });
    }
  }

  // Save profile
  db.prepare('UPDATE users SET profile_json = ? WHERE wallet = ?').run(JSON.stringify(profile), wallet);

  // Emit badge earned event
  if (newBadges.length > 0) {
    try {
      const io = getIO();
      const room = `user:${wallet}`;
      const socketsInRoom = io.sockets.adapter.rooms.get(room);
      console.log(`[Badge] Emitting to ${room}, listeners: ${socketsInRoom ? socketsInRoom.size : 0}`);
      io.to(room).emit('badge:earned', newBadges);
    } catch (err) {
      console.error('[Badge] Failed to emit badge event:', err);
    }
  }

  return newBadges;
}

// ================================================================
// FISH STATE MANAGEMENT
// ================================================================

function updateFishStates() {
  const now = new Date().toISOString();
  const tank = loadTankState();

  // Fish state uses last_state_update
  const lastStateUpdate = tank.last_state_update || tank.created_at || now;
  const hoursSinceState = (new Date(now) - new Date(lastStateUpdate)) / (1000 * 60 * 60);

  // Hunger decays by 20 points per 24 hours
  const hungerDecay = (hoursSinceState / 24) * 20;

  const allFish = getAllFish();
  allFish.forEach(fish => {
    const decayMultiplier = (tank.cleanliness || 100) <= 20 ? 2 : 1;
    const newHunger = Math.max(0, (fish.hunger || 100) - (hungerDecay * decayMultiplier));
    let newState = fish.state || 'healthy';

    if (newHunger <= 0) {
      newState = 'ghost';
      updateFish(fish.id, {
        hunger: newHunger,
        state: newState,
        health: fish.health || 100,
        last_ghost_at: now
      });
    } else {
      if (newHunger < 20) newState = 'pale';
      else if (newHunger < 50) newState = 'sluggish';
      else newState = 'healthy';

      updateFish(fish.id, {
        hunger: newHunger,
        state: newState,
        health: fish.health || 100
      });
    }
  });

  // Cleanliness uses its own last_cleanliness_update
  // 24 hours to go from fully clean to fully dirty = 4.1667% per hour
  const lastCleanUpdate = tank.last_cleanliness_update || tank.last_state_update || tank.created_at || now;
  const hoursSinceClean = (new Date(now) - new Date(lastCleanUpdate)) / (1000 * 60 * 60);
  const cleanlinessDecay = hoursSinceClean * 4.1667;
  const newCleanliness = Math.max(0, Math.min(100, (tank.cleanliness || 100) - cleanlinessDecay));

  saveTankState({
    cleanliness: newCleanliness,
    last_state_update: now,
    last_cleanliness_update: now
  });
}

// ================================================================
// PRICE TRACKING
// ================================================================

const COINGECKO_ID = 'cypher-tempre';
let priceCache = { price: 0.00071251, change: 10.32386207704213, timestamp: 0 };
const PRICE_CACHE_MS = 60000;

async function fetchCoinGeckoPrice() {
  const now = Date.now();
  if (now - priceCache.timestamp < PRICE_CACHE_MS) return priceCache;

  try {
    const https = require('https');
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${COINGECKO_ID}&vs_currencies=usd&include_24hr_change=true`;

    return new Promise((resolve) => {
      const options = {
        headers: {
          'User-Agent': 'CPHY-Tank/1.0 (https://cphy.io)'
        }
      };
      https.get(url, options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            if (res.statusCode !== 200) {
              console.log(`[Price] CoinGecko returned ${res.statusCode}: ${data.substring(0, 200)}`);
              resolve(priceCache.timestamp > 0 ? priceCache : { price: 0.00071251, change: 0, timestamp: now });
              return;
            }
            const json = JSON.parse(data);
            const tokenData = json[COINGECKO_ID];
            if (tokenData && tokenData.usd !== undefined) {
              priceCache = { price: tokenData.usd, change: tokenData.usd_24h_change || 0, timestamp: now };
              resolve(priceCache);
            } else {
              console.log('[Price] Missing token data in response:', JSON.stringify(json).substring(0, 200));
              resolve(priceCache.timestamp > 0 ? priceCache : { price: 0.00071251, change: 0, timestamp: now });
            }
          } catch (e) {
            console.log('[Price] JSON parse error:', e.message);
            resolve(priceCache.timestamp > 0 ? priceCache : { price: 0.00071251, change: 0, timestamp: now });
          }
        });
      }).on('error', (err) => {
        console.log('[Price] HTTP error:', err.message);
        resolve(priceCache.timestamp > 0 ? priceCache : { price: 0.00071251, change: 0, timestamp: now });
      });
    });
  } catch (err) {
    console.log('[Price] Unexpected error:', err.message);
    return priceCache.timestamp > 0 ? priceCache : { price: 0.00071251, change: 0, timestamp: now };
  }
}

// Chat toll configuration
const CHAT_TOLL = {
  baseCost: 1,              // 1 CPHY per message
  whaleThreshold: 10000,    // ≥ 10K CPHY = free
  discountThreshold: 1000,  // ≥ 1K CPHY = 50% off
  discountRate: 0.5,        // 50% discount
  maxPendingToll: 50,       // Block chat if pending > 50
  warningThreshold: 10,     // Show warning if pending > 10
  settlementBatchSize: 10   // Settle after 10 messages
};

// ================================================================
// CHAT TOLL HELPERS
// ================================================================

function getTollStatus(wallet) {
  let toll = db.prepare('SELECT * FROM chat_tolls WHERE wallet = ?').get(wallet);
  if (!toll) {
    db.prepare('INSERT OR IGNORE INTO chat_tolls (wallet) VALUES (?)').run(wallet);
    toll = db.prepare('SELECT * FROM chat_tolls WHERE wallet = ?').get(wallet);
  }
  return toll;
}

function calculateToll(wallet) {
  const user = getOrCreateUser(wallet);
  if (user.is_admin) return { toll: 0, exempt: true, reason: 'admin' };

  // Check whale status (would need real balance check in production)
  // For now, check if user has spent enough to qualify
  const profile = JSON.parse(user.profile_json || '{}');
  const stats = profile.stats || {};
  const totalSpent = stats.totalSpent || 0;

  if (totalSpent >= CHAT_TOLL.whaleThreshold) {
    return { toll: 0, exempt: true, reason: 'whale' };
  }
  if (totalSpent >= CHAT_TOLL.discountThreshold) {
    return { toll: CHAT_TOLL.baseCost * CHAT_TOLL.discountRate, exempt: false, reason: 'discount' };
  }
  return { toll: CHAT_TOLL.baseCost, exempt: false, reason: 'standard' };
}

function accumulateToll(wallet, amount) {
  db.prepare(`
    UPDATE chat_tolls
    SET pending_toll = pending_toll + ?, messages_count = messages_count + 1
    WHERE wallet = ?
  `).run(amount, wallet);
}

function settleToll(wallet) {
  const toll = getTollStatus(wallet);
  if (toll.pending_toll < 1) return { success: true, settled: 0 };

  try {
    // In production, this would call transferCPHY()
    // For MVP, we just record it as pending and mark as spent
    db.prepare(`
      UPDATE chat_tolls
      SET toll_paid = toll_paid + pending_toll, pending_toll = 0, last_settled_at = ?, is_delinquent = FALSE
      WHERE wallet = ?
    `).run(new Date().toISOString(), wallet);

    return { success: true, settled: toll.pending_toll };
  } catch (error) {
    db.prepare('UPDATE chat_tolls SET is_delinquent = TRUE, delinquent_since = ? WHERE wallet = ?')
      .run(new Date().toISOString(), wallet);
    return { success: false, error: error.message };
  }
}

// ================================================================
// PIN HELPERS
// ================================================================

function getActivePins() {
  const now = new Date().toISOString();
  return db.prepare(`
    SELECT * FROM chat_messages
    WHERE is_pinned = TRUE AND pin_expires_at > ?
    ORDER BY CASE pin_tier WHEN 'premium' THEN 1 ELSE 2 END, created_at DESC
  `).all(now);
}

function pinMessage(messageId, tier, wallet) {
  const tierConfig = tier === 'premium'
    ? { cost: 1000, duration: 7 * 24 * 60 * 60 * 1000, max: 1 }
    : { cost: 100, duration: 24 * 60 * 60 * 1000, max: 3 };

  const now = new Date();
  const expiresAt = new Date(now.getTime() + tierConfig.duration);

  // Check current pins
  const activePins = getActivePins();
  const pinsOfTier = activePins.filter(p => p.pin_tier === tier);

  // If at max, bump the oldest
  if (pinsOfTier.length >= tierConfig.max) {
    const oldest = pinsOfTier[pinsOfTier.length - 1];
    db.prepare(`
      UPDATE chat_messages SET is_pinned = FALSE, pin_tier = NULL, pin_expires_at = NULL
      WHERE id = ?
    `).run(oldest.id);
  }

  // Pin the new message
  db.prepare(`
    UPDATE chat_messages
    SET is_pinned = TRUE, pin_tier = ?, pin_expires_at = ?
    WHERE id = ?
  `).run(tier, expiresAt.toISOString(), messageId);

  return { cost: tierConfig.cost, expiresAt };
}

// ================================================================
// DM HELPERS
// ================================================================

function getOrCreateDMConversation(walletA, walletB) {
  const [a, b] = [walletA, walletB].map(w => w.toLowerCase().trim()).sort();
  let conv = db.prepare('SELECT * FROM dm_conversations WHERE user_a_wallet = ? AND user_b_wallet = ?').get(a, b);
  if (!conv) {
    const result = db.prepare('INSERT INTO dm_conversations (user_a_wallet, user_b_wallet) VALUES (?, ?)').run(a, b);
    conv = db.prepare('SELECT * FROM dm_conversations WHERE id = ?').get(result.lastInsertRowid);
  }
  return conv;
}

// ================================================================
// CHAT COMMANDS
// ================================================================

const CHAT_COMMANDS = {
  price: async (args, wallet) => {
    const price = await fetchCoinGeckoPrice();
    return `💰 CPHY Price: $${price.price.toFixed(6)} (${price.change >= 0 ? '+' : ''}${price.change.toFixed(1)}%)`;
  },
  feed: async (args, wallet) => {
    const fish = getUserFish(wallet);
    if (fish.length === 0) return '❌ You need a fish first! Buy one from the shop.';
    return `🐟 ${fish[0].custom_name || fish[0].name}'s hunger: ${Math.round(fish[0].hunger)}%`;
  },
  clean: async (args, wallet) => {
    const tank = loadTankState();
    return `🧹 Tank cleanliness: ${Math.round(tank.cleanliness)}%`;
  },
  leaderboard: async (args, wallet) => {
    return '🏆 Check the leaderboard panel on the right!';
  },
  tip: async (args, wallet) => {
    const [target, amount] = args;
    if (!target) return '💸 Usage: /tip @username amount\nExample: /tip @cryptofish 50';

    // Resolve target - could be @username or wallet address
    let targetWallet = target;
    let resolvedUsername = null;
    if (target.startsWith('@')) {
      const username = target.slice(1);
      const user = db.prepare('SELECT wallet, username FROM users WHERE LOWER(username) = LOWER(?)').get(username);
      if (!user) return `❌ User @${username} not found`;
      targetWallet = user.wallet;
      resolvedUsername = user.username;
    } else if (!target.startsWith('0x')) {
      // Try as username without @
      const user = db.prepare('SELECT wallet, username FROM users WHERE LOWER(username) = LOWER(?)').get(target);
      if (user) {
        targetWallet = user.wallet;
        resolvedUsername = user.username;
      }
    }

    if (!targetWallet.startsWith('0x')) return `❌ Invalid target. Use @username or wallet address`;
    if (targetWallet.toLowerCase() === wallet.toLowerCase()) return `❌ Can't tip yourself!`;

    // Return structured data for frontend to open tip modal
    return {
      _tipModal: true,
      recipientWallet: targetWallet,
      recipientUsername: resolvedUsername || targetWallet.slice(0, 6) + '...' + targetWallet.slice(-4),
      suggestedAmount: amount ? parseFloat(amount) : null
    };
  },
  pin: async (args, wallet) => {
    return `📌 Pin a message: type it in chat, then hover and click 📌. Standard: 100 CPHY (24h), Premium: 1000 CPHY (7d)`;
  },
  question: async (args, wallet) => {
    const content = args.join(' ').trim();
    if (!content) return `❓ Usage: /question Your question here`;
    return { _messageType: 'question', content };
  },
  challenge: async (args, wallet) => {
    const content = args.join(' ').trim();
    if (!content) return `🏆 Usage: /challenge Your challenge here`;
    return { _messageType: 'challenge', content };
  },
  job: async (args, wallet) => {
    const content = args.join(' ').trim();
    if (!content) return `💼 Usage: /job Your job post here`;
    return { _messageType: 'job', content };
  },
  link: async (args, wallet) => {
    const url = args[0];
    if (!url) return '🔗 Usage: /link https://example.com';
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      return '❌ URL must start with http:// or https://';
    }
    return { _messageType: 'link', content: url };
  },
  help: async (args, wallet) => {
    return `📚 Commands: /price, /feed, /clean, /leaderboard, /tip @username amount, /pin, /textsize, /question, /challenge, /job, /link, /poll, /help`;
  }
};

async function parseChatCommand(message, wallet) {
  if (!message.startsWith('/')) return null;

  const parts = message.slice(1).split(' ');
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1);

  const handler = CHAT_COMMANDS[cmd];
  if (!handler) return `❌ Unknown command: /${cmd}. Try /help`;

  try {
    return await handler(args, wallet);
  } catch (error) {
    return `❌ Error: ${error.message}`;
  }
}

// ================================================================
// FRIENDS HELPERS
// ================================================================

function getFriendsList(wallet) {
  const friends = db.prepare(`
    SELECT
      CASE WHEN requester_wallet = ? THEN recipient_wallet ELSE requester_wallet END as friend_wallet,
      status, accepted_at
    FROM friends
    WHERE (requester_wallet = ? OR recipient_wallet = ?) AND status = 'accepted'
  `).all(wallet, wallet, wallet);
  return friends;
}

function getPendingRequests(wallet) {
  return db.prepare(`
    SELECT requester_wallet, created_at
    FROM friends
    WHERE recipient_wallet = ? AND status = 'pending'
  `).all(wallet);
}

app.get('/api/tank', (req, res) => {
  const tank = loadTankState();
  const fish = getAllFish();
  res.json({
    ...tank,
    tankLevel: tank.level,
    items: fish,
    lastCleanlinessUpdate: tank.last_cleanliness_update,
    lastStateUpdate: tank.last_state_update,
    communityFoodPool: tank.community_food_pool,
    communityFoodOverflow: tank.community_food_overflow,
    createdAt: tank.created_at
  });
});

app.get('/api/tank-config', (req, res) => {
  res.json(TANK_CONFIG);
});

app.get('/api/shop', (req, res) => {
  res.json(SHOP_ITEMS);
});

// Verify transaction middleware
async function verifyTxHash(req, res, next) {
  // Dev test bypass REMOVED for production safety
  // Any test bypass must be explicitly enabled via env var
  const DEV_TEST_ENABLED = process.env.DEV_TEST_ENABLED === 'true';
  if (DEV_TEST_ENABLED && req.headers['x-dev-test'] === 'true') {
    console.log('[Verify] DEV BYPASS for', req.path);
    return next();
  }

  const { txHash, buyer, wallet, amount } = req.body;
  const buyerAddress = buyer || wallet;
  if (!txHash || !buyerAddress) {
    return res.status(400).json({ error: 'txHash and buyer required' });
  }
  if (isTxSpent(txHash)) {
    return res.status(400).json({ error: 'Transaction already used' });
  }

  try {
    const result = await verifyTransaction(txHash, amount || 1, TREASURY_WALLET);
    if (!result.valid) {
      return res.status(400).json({ error: 'Transaction verification failed: ' + result.error });
    }
    markTxSpent(txHash, buyerAddress, req.path);
    req.verifiedTx = result;
    next();
  } catch (error) {
    return res.status(500).json({ error: 'Transaction verification error: ' + error.message });
  }
}

// Buy fish
app.post('/api/buy', verifyTxHash, (req, res) => {
  const { buyer, itemId, fishName } = req.body;
  const item = SHOP_ITEMS.fish.find(i => i.id === itemId);
  if (!item) return res.status(400).json({ error: 'Invalid item' });

  const user = getOrCreateUser(buyer);
  if (!hasUsername(buyer)) {
    return res.status(403).json({ error: 'Username required. Set a username before purchasing.' });
  }
  const existingFish = getUserFish(buyer);

  if (existingFish.length > 0) {
    // Upgrade: sell old fish, buy new
    const oldFish = existingFish[0];
    if (item.size <= (oldFish.size || 0)) {
      return res.status(400).json({ error: 'New fish must be larger' });
    }
    const deleted = deleteFish(oldFish.id);
    if (!deleted) {
      console.error('[Buy] Failed to delete old fish:', oldFish.id);
      return res.status(500).json({ error: 'Failed to remove old fish' });
    }
  }

  const instanceId = `${itemId}-${Date.now()}`;
  const fish = {
    instanceId,
    buyer,
    name: item.name,
    customName: fishName || item.name,
    type: item.type,
    color: item.color,
    size: item.size,
    speed: item.speed,
    hunger: 100,
    health: 100,
    state: 'healthy',
    price: item.price,
    purchasedAt: new Date().toISOString()
  };

  insertFish(fish);

  const tank = loadTankState();
  const oldValue = tank.total_value || 0;
  const oldFishValue = existingFish.length > 0 ? (existingFish[0].value || 0) : 0;
  saveTankState({ total_value: oldValue - oldFishValue + item.price });
  broadcastTankUpdate();

  recordTransaction(req.body.txHash, buyer, TREASURY_WALLET, item.price, 'buy', 'confirmed', { itemId, fishName });

  const newBadges = checkBadges(buyer, 'buy_fish', { amount: item.price, isBiggest: item.size >= 640 });

  const senderUser = getOrCreateUser(buyer);
  const senderName = senderUser.username || buyer.slice(0, 6) + '...' + buyer.slice(-4);
  addChatMessage('system', 'System', `${senderName} bought a ${item.name}!`, true);

  res.json({ success: true, fish, newBadges });
});

// Feed individual
app.post('/api/feed-individual', verifyTxHash, (req, res) => {
  const { buyer } = req.body;
  if (!hasFish(buyer)) {
    return res.status(403).json({ error: 'Fish required. Buy a fish before interacting.' });
  }
  const userFish = getUserFish(buyer);
  if (userFish.length === 0) return res.status(400).json({ error: 'No fish' });

  const fish = userFish[0];
  const newHunger = Math.min(100, (fish.hunger || 0) + 20);
  updateFish(fish.id, { hunger: newHunger });
  broadcastTankUpdate();

  recordTransaction(req.body.txHash, buyer, TREASURY_WALLET, 1, 'feed', 'confirmed');
  const newBadges = checkBadges(buyer, 'feed_individual');

  res.json({ success: true, message: `Fed ${fish.custom_name || fish.name}! Hunger: ${Math.round(newHunger)}%`, newBadges });
});

// Feed community
app.post('/api/feed-community', verifyTxHash, (req, res) => {
  const { buyer, amount } = req.body;
  if (!hasFish(buyer)) {
    return res.status(403).json({ error: 'Fish required. Buy a fish before interacting.' });
  }
  const amt = parseInt(amount) || 1;

  const tank = loadTankState();
  const newPool = (tank.community_food_pool || 0) + amt;
  const overflow = newPool > 100 ? newPool - 100 : 0;
  const pool = Math.min(100, newPool);

  saveTankState({ community_food_pool: pool, community_food_overflow: (tank.community_food_overflow || 0) + overflow });

  recordTransaction(req.body.txHash, buyer, TREASURY_WALLET, amt, 'feed_community', 'confirmed');
  const newBadges = checkBadges(buyer, 'feed_community', { amount: amt });

  // Auto-feed fish from community pool
  const allFish = getAllFish();
  allFish.forEach(f => {
    const newHunger = Math.min(100, (f.hunger || 0) + (amt * 0.5));
    updateFish(f.id, { hunger: newHunger });
  });
  broadcastTankUpdate();

  const senderUser = getOrCreateUser(buyer);
  const senderName = senderUser.username || buyer.slice(0, 6) + '...' + buyer.slice(-4);
  addChatMessage('system', 'System', `${senderName} added ${amt} food to the community pool!`, true);

  res.json({ success: true, message: `Added ${amt} food!`, newBadges });
});

// Rename fish
app.post('/api/rename', verifyTxHash, (req, res) => {
  const { buyer, newName } = req.body;
  const userFish = getUserFish(buyer);
  if (userFish.length === 0) return res.status(400).json({ error: 'No fish' });

  updateFish(userFish[0].id, { custom_name: newName });
  recordTransaction(req.body.txHash, buyer, TREASURY_WALLET, 5, 'rename', 'confirmed', { newName });

  res.json({ success: true, message: `Fish renamed to ${newName}!` });
});

// Clean tank - FREE community action, no tx required. Human scrubbing only (mouse events), no API agents.
app.post('/api/clean', (req, res) => {
  const { buyer, duration } = req.body;
  if (!buyer) return res.status(400).json({ error: 'buyer required' });
  if (!duration || duration <= 0) return res.status(400).json({ error: 'duration required' });

  // Rate limit: max 1 clean request per 2 seconds per wallet
  const now = Date.now();
  const lastClean = CLEAN_RATE_LIMITS.get(buyer);
  if (lastClean && (now - lastClean) < 2000) {
    return res.status(429).json({ error: 'Scrubbing too fast, take a break' });
  }
  CLEAN_RATE_LIMITS.set(buyer, now);

  const tank = loadTankState();

  // Use actual scrub duration: 3600 seconds = 100% clean
  const scrubDuration = parseFloat(duration) || 0;
  const cleanedAmount = Math.min(100, (scrubDuration / 3600) * 100);
  const newCleanliness = Math.min(100, (tank.cleanliness || 0) + cleanedAmount);

  saveTankState({ cleanliness: newCleanliness, last_cleanliness_update: new Date().toISOString() });
  broadcastTankUpdate();

  // Pass actual seconds for badge stats (cleanSeconds tracks real scrub time)
  const newBadges = checkBadges(buyer, 'clean', { amount: scrubDuration });

  res.json({ success: true, cleanliness: newCleanliness, cleanedAmount, scrubDuration, message: `Scrubbed ${scrubDuration.toFixed(1)}s, cleaned ${cleanedAmount.toFixed(2)}%`, newBadges });
});

// Chat (with tolls)
app.get('/api/chat', (req, res) => {
  const { beforeId, limit = 50 } = req.query;
  const messages = getChatMessages(parseInt(limit), beforeId ? parseInt(beforeId) : null);
  const pinned = getActivePins();
  res.json({ messages, pinned });
});

app.post('/api/chat/send', async (req, res) => {
  const { user, message, replyToId } = req.body;
  if (!user || !message) return res.status(400).json({ error: 'User and message required' });
  if (message.length > 500) return res.status(400).json({ error: 'Message too long' });

  if (!hasFish(user)) {
    return res.status(403).json({ error: 'Fish required. Buy a fish before interacting.' });
  }

  const userRecord = getOrCreateUser(user);
  if (userRecord.is_banned) return res.status(403).json({ error: 'User banned' });

  // Check if it's a command
  const commandResult = await parseChatCommand(message, user);
  if (commandResult) {
    // Check if it's a structured command response (e.g., tip modal, message type)
    if (typeof commandResult === 'object' && commandResult._tipModal) {
      return res.json({ 
        success: true, 
        isCommand: true, 
        tipModal: commandResult 
      });
    }
    
    // Check if it's a message type command (question, challenge, job, link)
    if (typeof commandResult === 'object' && commandResult._messageType) {
      // Link messages cost 10 credits; others cost 1
      const creditCost = commandResult._messageType === 'link' ? 10 : 1;
      const credits = userRecord.chat_credits || 0;
      if (credits < creditCost) {
        return res.status(402).json({ 
          error: `No chat credits. /link costs ${creditCost} credits. Buy credits in the store!`,
          credits: 0
        });
      }
      const newCredits = credits - creditCost;
      db.prepare('UPDATE users SET chat_credits = ? WHERE wallet = ?').run(newCredits, user.toLowerCase().trim());
      
      const msgId = addChatMessage(user, userRecord.username || user, commandResult.content, false, commandResult._messageType);
      
      if (replyToId) {
        db.prepare('UPDATE chat_messages SET reply_to_id = ? WHERE id = ?').run(replyToId, msgId);
      }
      
      const newBadges = checkBadges(user, 'chat');
      
      // Emit to all connected clients in real-time (include parent data for replies)
      try {
        const io = getIO();
        const msg = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId);
        if (replyToId) {
          const parentMsg = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(replyToId);
          msg._replyParent = parentMsg;
        }
        io.to('tank:global').emit('chat:message', msg);
      } catch (err) {}
      
      return res.json({ 
        success: true, 
        id: msgId, 
        isCommand: true,
        messageType: commandResult._messageType,
        creditsUsed: creditCost,
        creditsRemaining: newCredits,
        newBadges
      });
    }

    const msgId = addChatMessage('system', 'System', commandResult, true);
    return res.json({ success: true, id: msgId, isCommand: true, result: commandResult });
  }

  // Credit-based chat system
  const credits = userRecord.chat_credits || 0;
  if (credits < 1) {
    return res.status(402).json({
      error: 'No chat credits. Buy credits in the store to chat!',
      credits: 0
    });
  }

  // Deduct 1 credit
  const newCredits = credits - 1;
  db.prepare('UPDATE users SET chat_credits = ? WHERE wallet = ?').run(newCredits, user.toLowerCase().trim());

  const msgId = addChatMessage(user, userRecord.username || user, message);

  // Update reply_to if provided
  if (replyToId) {
    db.prepare('UPDATE chat_messages SET reply_to_id = ? WHERE id = ?').run(replyToId, msgId);
  }

  const newBadges = checkBadges(user, 'chat');

  // Emit to all connected clients in real-time (include parent data for replies)
  try {
    const io = getIO();
    const msg = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId);
    if (replyToId) {
      const parentMsg = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(replyToId);
      msg._replyParent = parentMsg;
    }
    io.to('tank:global').emit('chat:message', msg);
  } catch (err) {
    // Socket.IO may not be initialized in tests
  }

  res.json({
    success: true,
    id: msgId,
    creditsUsed: 1,
    creditsRemaining: newCredits,
    newBadges
  });
});

// Pin message
app.post('/api/chat/pin', verifyTxHash, (req, res) => {
  const { wallet, messageId, tier } = req.body;
  if (!wallet || !messageId || !tier) return res.status(400).json({ error: 'wallet, messageId, and tier required' });
  if (!['standard', 'premium'].includes(tier)) return res.status(400).json({ error: 'tier must be standard or premium' });

  const cost = tier === 'premium' ? 1000 : 100;

  // Pin the message
  const result = pinMessage(messageId, tier, wallet);

  // Record the transaction
  recordTransaction(
    req.body.txHash,
    wallet,
    TREASURY_WALLET,
    cost,
    'pin',
    'confirmed',
    { tier, messageId }
  );

  const pinner = getOrCreateUser(wallet);
  const pinnerName = pinner.username || wallet.slice(0, 6) + '...' + wallet.slice(-4);
  addChatMessage('system', 'System', `📌 ${pinnerName} pinned a message (${tier})!`, true);

  res.json({ success: true, pin: result });
});

// React to message
app.post('/api/chat/react', (req, res) => {
  const { wallet, messageId, reaction } = req.body;
  if (!wallet || !messageId || !reaction) return res.status(400).json({ error: 'Missing fields' });
  if (!hasFish(wallet)) {
    return res.status(403).json({ error: 'Fish required. Buy a fish before interacting.' });
  }

  const validReactions = ['🐟', '🔥', '💀', '❤️', '🚀', '🎉', '🤔', '👀'];
  if (!validReactions.includes(reaction)) return res.status(400).json({ error: 'Invalid reaction' });

  const msg = db.prepare('SELECT reactions_json FROM chat_messages WHERE id = ?').get(messageId);
  if (!msg) return res.status(404).json({ error: 'Message not found' });

  const reactions = JSON.parse(msg.reactions_json || '{}');
  reactions[reaction] = (reactions[reaction] || 0) + 1;

  db.prepare('UPDATE chat_messages SET reactions_json = ? WHERE id = ?').run(JSON.stringify(reactions), messageId);

  res.json({ success: true, reactions });
});

// ═══════════════════════════════════════════════════════
// PREMIUM MESSAGE ENDPOINTS
// ═══════════════════════════════════════════════════════

// Style a message (5 CPHY)
app.post('/api/chat/style', async (req, res) => {
  const { wallet, message, style, replyToId } = req.body;
  if (!wallet || !message) return res.status(400).json({ error: 'wallet and message required' });
  if (message.length > 500) return res.status(400).json({ error: 'Message too long' });

  const userRecord = getOrCreateUser(wallet);
  if (userRecord.is_banned) return res.status(403).json({ error: 'User banned' });

  // Cost: 5 CPHY
  const credits = userRecord.chat_credits || 0;
  if (credits < 5) {
    return res.status(402).json({ error: 'Styled messages cost 5 CPHY. Buy credits in the store!' });
  }

  const newCredits = credits - 5;
  db.prepare('UPDATE users SET chat_credits = ? WHERE wallet = ?').run(newCredits, wallet.toLowerCase().trim());

  const styleJson = JSON.stringify(style || {});
  const msgId = addChatMessage(wallet, userRecord.username || wallet, message, false, 'styled', styleJson);

  if (replyToId) {
    db.prepare('UPDATE chat_messages SET reply_to_id = ? WHERE id = ?').run(replyToId, msgId);
  }

  // Emit to all clients
  try {
    const io = getIO();
    const msg = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId);
    if (replyToId) {
      const parentMsg = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(replyToId);
      msg._replyParent = parentMsg;
    }
    io.to('tank:global').emit('chat:message', msg);
  } catch (err) {}

  res.json({ success: true, id: msgId, creditsUsed: 5, creditsRemaining: newCredits });
});

// Upload image (20 CPHY)
app.post('/api/chat/image', upload.single('image'), async (req, res) => {
  const { wallet, caption, replyToId } = req.body;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });

  const userRecord = getOrCreateUser(wallet);
  if (userRecord.is_banned) return res.status(403).json({ error: 'User banned' });

  // Handle URL-based image (paste from web)
  if (!req.file && req.body.imageUrl) {
    // Validate URL
    const url = req.body.imageUrl;
    if (!url.match(/^https?:\/\/.+\.(jpg|jpeg|png|gif)(\?.*)?$/i)) {
      return res.status(400).json({ error: 'Invalid image URL' });
    }

    // Cost: 20 CPHY
    const credits = userRecord.chat_credits || 0;
    if (credits < 20) {
      return res.status(402).json({ error: 'Images cost 20 CPHY. Buy credits in the store!' });
    }

    const newCredits = credits - 20;
    db.prepare('UPDATE users SET chat_credits = ? WHERE wallet = ?').run(newCredits, wallet.toLowerCase().trim());

    const content = caption || '🖼️ Image';
    const msgId = addChatMessage(wallet, userRecord.username || wallet, content, false, 'image', '{}', url);

    if (replyToId) {
      db.prepare('UPDATE chat_messages SET reply_to_id = ? WHERE id = ?').run(replyToId, msgId);
    }

    try {
      const io = getIO();
      const msg = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId);
      io.to('tank:global').emit('chat:message', msg);
    } catch (err) {}

    return res.json({ success: true, id: msgId, creditsUsed: 20, creditsRemaining: newCredits, url });
  }

  // Handle file upload
  if (!req.file) {
    return res.status(400).json({ error: 'No image provided' });
  }

  // Cost: 20 CPHY
  const credits = userRecord.chat_credits || 0;
  if (credits < 20) {
    // Clean up uploaded file
    fs.unlinkSync(req.file.path);
    return res.status(402).json({ error: 'Images cost 20 CPHY. Buy credits in the store!' });
  }

  const newCredits = credits - 20;
  db.prepare('UPDATE users SET chat_credits = ? WHERE wallet = ?').run(newCredits, wallet.toLowerCase().trim());

  const imageUrl = '/uploads/' + req.file.filename;
  const content = caption || '🖼️ Image';
  const msgId = addChatMessage(wallet, userRecord.username || wallet, content, false, 'image', '{}', imageUrl);

  if (replyToId) {
    db.prepare('UPDATE chat_messages SET reply_to_id = ? WHERE id = ?').run(replyToId, msgId);
  }

  try {
    const io = getIO();
    const msg = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId);
    io.to('tank:global').emit('chat:message', msg);
  } catch (err) {}

  res.json({ success: true, id: msgId, creditsUsed: 20, creditsRemaining: newCredits, url: imageUrl });
});

// Upload/embed GIF (10 CPHY)
app.post('/api/chat/gif', upload.single('gif'), async (req, res) => {
  const { wallet, caption, replyToId } = req.body;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });

  const userRecord = getOrCreateUser(wallet);
  if (userRecord.is_banned) return res.status(403).json({ error: 'User banned' });

  // Handle URL-based GIF (embed from Giphy/Tenor)
  if (!req.file && req.body.gifUrl) {
    const url = req.body.gifUrl;
    // Allow any HTTPS URL for GIF embeds (Giphy, Tenor, etc.)
    if (!url.match(/^https?:\/\//i)) {
      return res.status(400).json({ error: 'Invalid GIF URL' });
    }

    // Cost: 10 CPHY
    const credits = userRecord.chat_credits || 0;
    if (credits < 10) {
      return res.status(402).json({ error: 'GIFs cost 10 CPHY. Buy credits in the store!' });
    }

    const newCredits = credits - 10;
    db.prepare('UPDATE users SET chat_credits = ? WHERE wallet = ?').run(newCredits, wallet.toLowerCase().trim());

    const content = caption || '🎬 GIF';
    const msgId = addChatMessage(wallet, userRecord.username || wallet, content, false, 'gif', '{}', url);

    if (replyToId) {
      db.prepare('UPDATE chat_messages SET reply_to_id = ? WHERE id = ?').run(replyToId, msgId);
    }

    try {
      const io = getIO();
      const msg = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId);
      io.to('tank:global').emit('chat:message', msg);
    } catch (err) {}

    return res.json({ success: true, id: msgId, creditsUsed: 10, creditsRemaining: newCredits, url });
  }

  // Handle file upload
  if (!req.file) {
    return res.status(400).json({ error: 'No GIF provided' });
  }

  // Cost: 10 CPHY
  const credits = userRecord.chat_credits || 0;
  if (credits < 10) {
    fs.unlinkSync(req.file.path);
    return res.status(402).json({ error: 'GIFs cost 10 CPHY. Buy credits in the store!' });
  }

  const newCredits = credits - 10;
  db.prepare('UPDATE users SET chat_credits = ? WHERE wallet = ?').run(newCredits, wallet.toLowerCase().trim());

  const gifUrl = '/uploads/' + req.file.filename;
  const content = caption || '🎬 GIF';
  const msgId = addChatMessage(wallet, userRecord.username || wallet, content, false, 'gif', '{}', gifUrl);

  if (replyToId) {
    db.prepare('UPDATE chat_messages SET reply_to_id = ? WHERE id = ?').run(replyToId, msgId);
  }

  try {
    const io = getIO();
    const msg = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId);
    io.to('tank:global').emit('chat:message', msg);
  } catch (err) {}

  res.json({ success: true, id: msgId, creditsUsed: 10, creditsRemaining: newCredits, url: gifUrl });
});

// ═══════════════════════════════════════════════════════
// POLL ENDPOINTS
// ═══════════════════════════════════════════════════════

app.post('/api/poll/create', (req, res) => {
  const { wallet, question, options, expiresAt } = req.body;
  if (!wallet || !question || !options || options.length < 2) {
    return res.status(400).json({ error: 'wallet, question, and at least 2 options required' });
  }
  if (options.length > 5) {
    return res.status(400).json({ error: 'Maximum 5 options allowed' });
  }

  const userRecord = getOrCreateUser(wallet);
  if (userRecord.is_banned) return res.status(403).json({ error: 'User banned' });

  // Must have a fish
  const userFish = getUserFish(wallet);
  if (userFish.length === 0) {
    return res.status(403).json({ error: 'You need a fish to create polls' });
  }

  // Cost: 10 CPHY
  const credits = userRecord.chat_credits || 0;
  if (credits < 10) {
    return res.status(402).json({ error: 'Polls cost 10 CPHY. Buy credits in the store!' });
  }

  const newCredits = credits - 10;
  db.prepare('UPDATE users SET chat_credits = ? WHERE wallet = ?').run(newCredits, wallet.toLowerCase().trim());

  const { pollId, messageId } = createPoll(wallet, question, options, expiresAt || null);

  // Emit new poll message to all clients
  try {
    const io = getIO();
    const msg = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(messageId);
    io.to('tank:global').emit('chat:message', msg);
  } catch (err) {}

  res.json({
    success: true,
    pollId,
    messageId,
    creditsRemaining: newCredits
  });
});

app.post('/api/poll/vote', (req, res) => {
  const { wallet, pollId, optionId } = req.body;
  if (!wallet || !pollId || !optionId) {
    return res.status(400).json({ error: 'wallet, pollId, and optionId required' });
  }

  const result = castVote(pollId, optionId, wallet.toLowerCase().trim());
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }

  // Get updated results
  const results = getPollResults(pollId);

  // Broadcast vote update to all clients
  try {
    const io = getIO();
    io.to('tank:global').emit('poll:vote', { pollId, results });
  } catch (err) {}

  res.json({ success: true, results });
});

app.get('/api/poll/results', (req, res) => {
  const { pollId, messageId, wallet } = req.query;
  if (!pollId && !messageId) return res.status(400).json({ error: 'pollId or messageId required' });

  let id = pollId;
  if (messageId && !pollId) {
    const poll = db.prepare('SELECT id FROM polls WHERE message_id = ?').get(messageId);
    if (!poll) return res.status(404).json({ error: 'Poll not found' });
    id = poll.id;
  }

  const results = getPollResults(id, wallet);
  res.json(results);
});

app.get('/api/poll/messages', (req, res) => {
  const limit = parseInt(req.query.limit) || 100;
  const messages = getPollMessages(limit);
  res.json({ messages });
});

// DM Endpoints
app.post('/api/dm/conversation/start', (req, res) => {
  const { wallet, recipientWallet } = req.body;
  if (!wallet || !recipientWallet) return res.status(400).json({ error: 'wallet and recipientWallet required' });
  if (wallet === recipientWallet) return res.status(400).json({ error: 'Cannot DM yourself' });

  const conv = getOrCreateDMConversation(wallet, recipientWallet);
  const recipient = getOrCreateUser(recipientWallet);

  res.json({
    success: true,
    conversation: {
      id: conv.id,
      recipient: {
        wallet: recipientWallet,
        username: recipient.username || recipientWallet.slice(0, 6) + '...' + recipientWallet.slice(-4)
      }
    }
  });
});

app.get('/api/dm/conversations', (req, res) => {
  const { wallet } = req.query;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });

  const conversations = db.prepare(`
    SELECT
      c.id,
      CASE WHEN c.user_a_wallet = ? THEN c.user_b_wallet ELSE c.user_a_wallet END as other_wallet,
      c.last_message_at,
      (SELECT COUNT(*) FROM dm_messages WHERE conversation_id = c.id AND is_read = FALSE AND sender_wallet != ?) as unread_count
    FROM dm_conversations c
    WHERE c.user_a_wallet = ? OR c.user_b_wallet = ?
    ORDER BY c.last_message_at DESC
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

  res.json({ conversations: enriched });
});

app.get('/api/dm/messages', (req, res) => {
  const { wallet, conversationId, beforeId, limit = 50 } = req.query;
  if (!wallet || !conversationId) return res.status(400).json({ error: 'wallet and conversationId required' });

  // Verify user is part of conversation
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

  res.json({ messages: messages.reverse(), hasMore: messages.length === parseInt(limit) });
});

app.post('/api/dm/conversation/delete', (req, res) => {
  const { wallet, conversationId } = req.body;
  if (!wallet || !conversationId) return res.status(400).json({ error: 'Missing fields' });

  const normalizedWallet = wallet.toLowerCase().trim();

  // Verify user is part of conversation
  const conv = db.prepare('SELECT * FROM dm_conversations WHERE id = ? AND (user_a_wallet = ? OR user_b_wallet = ?)')
    .get(conversationId, normalizedWallet, normalizedWallet);
  if (!conv) return res.status(403).json({ error: 'Not authorized' });

  // Delete conversation (cascades to messages)
  db.prepare('DELETE FROM dm_conversations WHERE id = ?').run(conversationId);

  res.json({ success: true, message: 'Conversation deleted' });
});

app.post('/api/dm/send', (req, res) => {
  const { wallet, conversationId, content } = req.body;
  if (!wallet || !conversationId || !content) return res.status(400).json({ error: 'Missing fields' });
  if (content.length > 500) return res.status(400).json({ error: 'Message too long' });

  const normalizedWallet = wallet.toLowerCase().trim();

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

  // Emit to both participants in real-time
  try {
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

    // Also notify the recipient's personal room
    const otherWallet = conv.user_a_wallet === wallet ? conv.user_b_wallet : conv.user_a_wallet;
    io.to(`user:${otherWallet}`).emit('dm:notification', {
      conversationId,
      sender: wallet,
      preview: content.slice(0, 50)
    });
  } catch (err) {
    // Socket.IO may not be initialized in tests
  }

  res.json({ success: true, id: result.lastInsertRowid });
});

// Friends Endpoints
app.post('/api/friends/request', (req, res) => {
  const { wallet, recipientWallet, recipientUsername } = req.body;

  // Support both old API (recipientWallet) and new (recipientUsername or generic recipient)
  let targetWallet = recipientWallet;
  let resolvedUsername = null;

  // If recipientUsername provided, resolve it to wallet
  if (recipientUsername) {
    const user = db.prepare('SELECT wallet, username FROM users WHERE LOWER(username) = LOWER(?)').get(recipientUsername.trim());
    if (!user) return res.status(404).json({ error: 'User not found' });
    targetWallet = user.wallet;
    resolvedUsername = user.username;
  }

  // Also accept generic "recipient" field that can be username or wallet
  const { recipient } = req.body;
  if (recipient && !targetWallet) {
    if (recipient.startsWith('0x') && recipient.length === 42) {
      targetWallet = recipient;
    } else {
      // Try to resolve as username
      const user = db.prepare('SELECT wallet, username FROM users WHERE LOWER(username) = LOWER(?)').get(recipient.trim());
      if (!user) return res.status(404).json({ error: 'User not found' });
      targetWallet = user.wallet;
      resolvedUsername = user.username;
    }
  }

  if (!wallet || !targetWallet) return res.status(400).json({ error: 'Missing fields' });
  if (wallet === targetWallet) return res.status(400).json({ error: 'Cannot friend yourself' });

  // Check if already friends
  const existing = db.prepare(`
    SELECT * FROM friends
    WHERE (requester_wallet = ? AND recipient_wallet = ?) OR (requester_wallet = ? AND recipient_wallet = ?)
  `).get(wallet, targetWallet, targetWallet, wallet);

  if (existing) return res.status(409).json({ error: 'Already friends or pending' });

  db.prepare('INSERT INTO friends (requester_wallet, recipient_wallet) VALUES (?, ?)').run(wallet, targetWallet);

  // Notify recipient in real-time
  try {
    const io = getIO();
    io.to(`user:${targetWallet}`).emit('friend:request', {
      requester: wallet,
      created_at: new Date().toISOString()
    });
  } catch (err) {
    // Socket.IO may not be initialized in tests
  }

  res.json({ success: true, message: 'Friend request sent', recipient: resolvedUsername || targetWallet });
});

app.post('/api/friends/accept', (req, res) => {
  const { wallet, requesterWallet } = req.body;
  if (!wallet || !requesterWallet) return res.status(400).json({ error: 'Missing fields' });

  const result = db.prepare(`
    UPDATE friends SET status = 'accepted', accepted_at = ?
    WHERE requester_wallet = ? AND recipient_wallet = ? AND status = 'pending'
  `).run(new Date().toISOString(), requesterWallet, wallet);

  if (result.changes === 0) return res.status(404).json({ error: 'Request not found' });

  res.json({ success: true, message: 'Friend request accepted' });
});

app.post('/api/friends/reject', (req, res) => {
  const { wallet, requesterWallet } = req.body;
  if (!wallet || !requesterWallet) return res.status(400).json({ error: 'Missing fields' });

  db.prepare(`
    DELETE FROM friends
    WHERE requester_wallet = ? AND recipient_wallet = ? AND status = 'pending'
  `).run(requesterWallet, wallet);

  res.json({ success: true, message: 'Friend request rejected' });
});

app.post('/api/friends/remove', (req, res) => {
  const { wallet, friendWallet } = req.body;
  if (!wallet || !friendWallet) return res.status(400).json({ error: 'Missing fields' });

  db.prepare(`
    DELETE FROM friends
    WHERE (requester_wallet = ? AND recipient_wallet = ?) OR (requester_wallet = ? AND recipient_wallet = ?)
  `).run(wallet, friendWallet, friendWallet, wallet);

  res.json({ success: true, message: 'Friend removed' });
});

app.get('/api/friends/list', (req, res) => {
  const { wallet } = req.query;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });

  const friends = getFriendsList(wallet);
  const enriched = friends.map(f => {
    const friend = getOrCreateUser(f.friend_wallet);
    return {
      wallet: f.friend_wallet,
      username: friend.username || f.friend_wallet.slice(0, 6) + '...' + f.friend_wallet.slice(-4),
      status: 'online' // Would be dynamic in production
    };
  });

  const pending = getPendingRequests(wallet);

  res.json({
    friends: enriched,
    pending: pending.map(p => ({
      wallet: p.requester_wallet,
      createdAt: p.created_at
    }))
  });
});

app.post('/api/friends/block', (req, res) => {
  const { wallet, targetWallet } = req.body;
  if (!wallet || !targetWallet) return res.status(400).json({ error: 'Missing fields' });

  // Remove any existing friendship
  db.prepare(`
    DELETE FROM friends
    WHERE (requester_wallet = ? AND recipient_wallet = ?) OR (requester_wallet = ? AND recipient_wallet = ?)
  `).run(wallet, targetWallet, targetWallet, wallet);

  // Add blocked entry
  db.prepare('INSERT OR REPLACE INTO friends (requester_wallet, recipient_wallet, status) VALUES (?, ?, ?)')
    .run(wallet, targetWallet, 'blocked');

  res.json({ success: true, message: 'User blocked' });
});

// Upgrade fund
app.post('/api/upgrade', verifyTxHash, (req, res) => {
  const { buyer, amount } = req.body;
  if (!hasFish(buyer)) {
    return res.status(403).json({ error: 'Fish required. Buy a fish before interacting.' });
  }
  const contribution = parseInt(amount) || 0;

  const fund = db.prepare('SELECT * FROM upgrade_fund WHERE id = 1').get();
  const newAmount = (fund.current_amount || 0) + contribution;
  const tank = loadTankState();
  const currentLevel = tank.level || 1;
  const nextLevelConfig = TANK_CONFIG.levels.find(l => l.level === currentLevel + 1);

  let upgraded = false;
  if (nextLevelConfig && newAmount >= nextLevelConfig.cost) {
    saveTankState({ level: nextLevelConfig.level, total_value: tank.total_value || 0 });
    broadcastTankUpdate();
    db.prepare('UPDATE upgrade_fund SET current_level = ?, current_amount = 0, target_amount = ? WHERE id = 1')
      .run(nextLevelConfig.level, nextLevelConfig.cost * 5);
    upgraded = true;
    addChatMessage('system', 'System', `🎉 TANK UPGRADED to Level ${nextLevelConfig.level}: ${nextLevelConfig.name}!`, true);
  } else {
    db.prepare('UPDATE upgrade_fund SET current_amount = ? WHERE id = 1').run(newAmount);
  }

  recordTransaction(req.body.txHash, buyer, TREASURY_WALLET, contribution, 'upgrade', 'confirmed');

  // Track spending for Tank Tycoon badges
  const newBadges = checkBadges(buyer, 'spend', { amount: contribution });

  res.json({ success: true, upgraded, message: upgraded ? 'Tank upgraded!' : `Contributed ${contribution} CPHY`, newBadges });
});

// Buy chat credits
app.post('/api/buy-chat-credits', verifyTxHash, (req, res) => {
  const { buyer, amount } = req.body;
  const credits = parseInt(amount) || 0;
  if (credits <= 0) return res.status(400).json({ error: 'amount must be > 0' });

  // Add credits to user's balance
  const user = getOrCreateUser(buyer);
  const newBalance = (user.chat_credits || 0) + credits;
  db.prepare('UPDATE users SET chat_credits = ? WHERE wallet = ?').run(newBalance, buyer.toLowerCase().trim());

  recordTransaction(req.body.txHash, buyer, TREASURY_WALLET, credits, 'chat_credit', 'confirmed', { credits });

  // Track spending for Tank Tycoon badges
  const newBadges = checkBadges(buyer, 'spend', { amount: credits });

  res.json({ success: true, credits: newBalance, purchased: credits, message: `+${credits} chat credits!`, newBadges });
});

// Faucet
const TCPHY_PER_CLAIM = FAUCET_AMOUNT_CPHY;
const ETH_PER_CLAIM = FAUCET_AMOUNT_ETH;

app.post('/api/faucet', async (req, res) => {
  const { walletAddress } = req.body;
  if (!walletAddress) return res.status(400).json({ error: 'walletAddress required' });

  const normalizedWallet = walletAddress.toLowerCase().trim();
  const now = Date.now();

  // Check claim limits
  const claimRecord = FAUCET_CLAIMS.get(normalizedWallet);
  if (claimRecord) {
    if (claimRecord.count >= MAX_FAUCET_CLAIMS) {
      return res.status(429).json({
        error: `Maximum ${MAX_FAUCET_CLAIMS} claims reached. Total: ${MAX_FAUCET_CLAIMS * FAUCET_AMOUNT_CPHY.toLocaleString()} tCPHY + ${MAX_FAUCET_CLAIMS * FAUCET_AMOUNT_ETH} ETH`,
        claimsUsed: claimRecord.count,
        maxClaims: MAX_FAUCET_CLAIMS
      });
    }
  }

  // Check if faucet wallet configured
  if (!FAUCET_WALLET_PRIVATE_KEY) {
    return res.status(503).json({ error: 'Faucet not configured. Add FAUCET_WALLET_PRIVATE_KEY to .env' });
  }

  try {
    // Setup provider and faucet wallet
    const provider = new ethers.JsonRpcProvider(CPHY_CONFIG.rpc);
    const faucetWallet = new ethers.Wallet(FAUCET_WALLET_PRIVATE_KEY, provider);

    // Check faucet ETH balance
    const faucetEthBalance = await provider.getBalance(faucetWallet.address);
    const faucetEth = parseFloat(ethers.formatEther(faucetEthBalance));
    if (faucetEth < FAUCET_AMOUNT_ETH) {
      return res.status(503).json({
        error: 'Faucet empty. Please contact admin to refill.',
        faucetBalance: `${faucetEth} ETH`
      });
    }

    const results = { eth: null, tcpy: null };

    // 1. Transfer ETH for gas
    try {
      const ethTx = await faucetWallet.sendTransaction({
        to: walletAddress,
        value: ethers.parseEther(FAUCET_AMOUNT_ETH.toString())
      });
      await ethTx.wait();
      results.eth = { hash: ethTx.hash, amount: FAUCET_AMOUNT_ETH };
      console.log(`[Faucet] Sent ${FAUCET_AMOUNT_ETH} ETH to ${walletAddress.slice(0, 10)}...`);
    } catch (err) {
      console.error('[Faucet] ETH transfer failed:', err.message);
      return res.status(500).json({ error: 'ETH transfer failed: ' + err.message });
    }

    // 2. Transfer tCPHY tokens
    try {
      const tokenAbi = ['function transfer(address recipient, uint256 amount) returns (bool)', 'function decimals() view returns (uint8)'];
      const tokenContract = new ethers.Contract(CPHY_CONFIG.address, tokenAbi, faucetWallet);
      const decimals = await tokenContract.decimals().catch(() => 18);
      const amountWei = ethers.parseUnits(FAUCET_AMOUNT_CPHY.toString(), decimals);

      const tcpyTx = await tokenContract.transfer(walletAddress, amountWei);
      await tcpyTx.wait();
      results.tcpy = { hash: tcpyTx.hash, amount: FAUCET_AMOUNT_CPHY };
      console.log(`[Faucet] Sent ${FAUCET_AMOUNT_CPHY.toLocaleString()} tCPHY to ${walletAddress.slice(0, 10)}...`);
    } catch (err) {
      console.error('[Faucet] tCPHY transfer failed:', err.message);
      // ETH sent but tCPHY failed
    }

    // Update claim record
    const newCount = claimRecord ? claimRecord.count + 1 : 1;
    FAUCET_CLAIMS.set(normalizedWallet, { count: newCount, lastClaim: now });

    // Record in DB
    recordTransaction(
      results.tcpy?.hash || results.eth?.hash || 'faucet-' + Date.now(),
      faucetWallet.address,
      walletAddress,
      FAUCET_AMOUNT_CPHY,
      'faucet',
      'confirmed',
      { ethTx: results.eth?.hash, tcpyTx: results.tcpy?.hash, claimNumber: newCount }
    );

    res.json({
      success: true,
      message: `Claimed ${FAUCET_AMOUNT_CPHY.toLocaleString()} tCPHY + ${FAUCET_AMOUNT_ETH} ETH`,
      amount: FAUCET_AMOUNT_CPHY,
      ethAmount: FAUCET_AMOUNT_ETH,
      claimsUsed: newCount,
      maxClaims: MAX_FAUCET_CLAIMS,
      remainingClaims: MAX_FAUCET_CLAIMS - newCount,
      transactions: results
    });

  } catch (error) {
    console.error('[Faucet] Error:', error);
    res.status(500).json({ error: 'Faucet failed: ' + error.message });
  }
});

// Events
app.get('/api/events', (req, res) => {
  const { wallet } = req.query;
  const activeEvents = db.prepare('SELECT * FROM events WHERE is_active = TRUE AND end_date > ?').all(new Date().toISOString());
  const claims = wallet ? db.prepare('SELECT event_id FROM user_event_claims WHERE wallet = ?').all(wallet).map(r => r.event_id) : [];

  const eventsWithClaimStatus = activeEvents.map(e => ({
    ...e,
    claimed: claims.includes(e.id)
  }));

  res.json({ events: eventsWithClaimStatus });
});

app.post('/api/events/claim', (req, res) => {
  const { wallet, eventId } = req.body;
  if (!wallet || !eventId) return res.status(400).json({ error: 'wallet and eventId required' });

  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  const now = new Date().toISOString();
  if (event.start_date > now || event.end_date < now) {
    return res.status(400).json({ error: 'Event not active' });
  }

  const existing = db.prepare('SELECT 1 FROM user_event_claims WHERE wallet = ? AND event_id = ?').get(wallet, eventId);
  if (existing) return res.status(400).json({ error: 'Already claimed' });

  db.prepare('INSERT INTO user_event_claims (wallet, event_id) VALUES (?, ?)').run(wallet, eventId);
  const newBadges = checkBadges(wallet, 'claim_event');

  res.json({
    success: true,
    collectible: { id: event.collectible_id, name: event.collectible_name },
    newBadges
  });
});

// User data
// Get all registered usernames (for autocomplete)
app.get('/api/users/names', (req, res) => {
  const users = db.prepare('SELECT username, wallet FROM users WHERE username IS NOT NULL').all();
  res.json({
    users: users.map(u => ({
      username: u.username,
      wallet: u.wallet
    }))
  });
});

app.get('/api/user', (req, res) => {
  const { wallet } = req.query;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });

  const user = getOrCreateUser(wallet);
  const normalizedWallet = user.wallet;
  const profile = JSON.parse(user.profile_json || '{}');
  const fish = getUserFish(normalizedWallet);
  const badges = db.prepare('SELECT badge_id FROM user_badges WHERE wallet = ?').all(normalizedWallet).map(r => r.badge_id);

  res.json({
    wallet: user.wallet,
    username: user.username || null,
    displayName: user.username || (fish[0]?.custom_name || fish[0]?.name) || wallet.slice(0, 6) + '...' + wallet.slice(-4),
    userNumber: user.user_number,
    joinedAt: user.joined_at,
    stats: profile.stats || {},
    collectibles: badges,
    fish: fish[0] || null,
    isAdmin: user.is_admin === 1,
    chatCredits: user.chat_credits || 0,
    tankCoins: user.tank_coins || 0
  });
});

app.post('/api/user/username', (req, res) => {
  const { wallet, username } = req.body;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });
  if (!username || username.trim().length === 0) {
    // Clear username
    db.prepare('UPDATE users SET username = NULL WHERE wallet = ?').run(wallet.toLowerCase().trim());
    return res.json({ success: true, username: null });
  }

  const clean = username.trim();

  // Validate: 3-20 chars, alphanumeric + underscore only
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(clean)) {
    return res.status(400).json({ error: 'Username must be 3-20 characters, alphanumeric and underscores only' });
  }

  // Check uniqueness (case-insensitive)
  const existing = db.prepare('SELECT wallet FROM users WHERE LOWER(username) = LOWER(?) AND wallet != ?').get(clean, wallet.toLowerCase().trim());
  if (existing) {
    return res.status(409).json({ error: 'Username already taken' });
  }

  db.prepare('UPDATE users SET username = ? WHERE wallet = ?').run(clean, wallet.toLowerCase().trim());
  res.json({ success: true, username: clean });
});

// Resolve username to wallet
app.get('/api/user/resolve', (req, res) => {
  const { username } = req.query;
  if (!username) return res.status(400).json({ error: 'username required' });

  const user = db.prepare('SELECT wallet FROM users WHERE LOWER(username) = LOWER(?)').get(username.trim());
  if (!user) return res.status(404).json({ error: 'User not found' });

  res.json({ wallet: user.wallet });
});

app.get('/api/user/stats', (req, res) => {
  const { wallet } = req.query;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });
  const user = getOrCreateUser(wallet);
  const profile = JSON.parse(user.profile_json || '{}');
  res.json({ wallet, stats: profile.stats || {} });
});

app.get('/api/user/collectibles', (req, res) => {
  const { wallet } = req.query;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });
  const badges = db.prepare('SELECT badge_id FROM user_badges WHERE wallet = ?').all(wallet).map(r => r.badge_id);
  res.json({ wallet, collectibles: badges });
});

// User credits
app.get('/api/user/credits', (req, res) => {
  const { wallet } = req.query;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });
  const user = getOrCreateUser(wallet);
  res.json({ wallet, chatCredits: user.chat_credits || 0, tankCoins: user.tank_coins || 0 });
});

// Leaderboard — returns all categories at once
app.get('/api/leaderboard', (req, res) => {
  // Top Spenders: total CPHY spent (buy, feed, rename, clean, upgrade, etc.)
  const topSpenders = db.prepare(`
    SELECT
      t.sender_wallet as wallet,
      COALESCE(u.username, t.sender_wallet) as username,
      SUM(t.amount) as totalSpent
    FROM transactions t
    LEFT JOIN users u ON LOWER(u.wallet) = LOWER(t.sender_wallet)
    WHERE t.status = 'confirmed' AND t.type IN ('buy', 'feed', 'rename', 'clean', 'upgrade', 'chat_toll', 'pin', 'feed_individual', 'feed_community')
    GROUP BY LOWER(t.sender_wallet)
    ORDER BY totalSpent DESC
    LIMIT 10
  `).all();

  // Survivors: longest time since last ghost (or since creation if never ghost)
  const survivors = db.prepare(`
    SELECT
      f.id,
      f.owner_wallet as wallet,
      COALESCE(u.username, f.owner_wallet) as username,
      f.name,
      f.custom_name,
      COALESCE(f.custom_name, f.name) as display_name,
      f.created_at,
      f.last_ghost_at,
      CASE
        WHEN f.last_ghost_at IS NOT NULL THEN f.last_ghost_at
        ELSE f.created_at
      END as survivor_since
    FROM fish f
    LEFT JOIN users u ON LOWER(u.wallet) = LOWER(f.owner_wallet)
    WHERE f.state != 'ghost'
    ORDER BY survivor_since ASC
    LIMIT 10
  `).all();

  // Top Tippers: total CPHY sent as tips
  const topTippers = db.prepare(`
    SELECT
      t.sender_wallet as wallet,
      COALESCE(u.username, t.sender_wallet) as username,
      SUM(t.amount) as totalTipped
    FROM transactions t
    LEFT JOIN users u ON LOWER(u.wallet) = LOWER(t.sender_wallet)
    WHERE t.type = 'tip' AND t.status = 'confirmed'
    GROUP BY LOWER(t.sender_wallet)
    ORDER BY totalTipped DESC
    LIMIT 10
  `).all();

  res.json({
    topSpenders: topSpenders.map(r => ({
      wallet: r.wallet,
      username: r.username,
      totalSpent: r.totalSpent
    })),
    survivors: survivors.map(r => {
      const since = new Date(r.survivor_since);
      const now = new Date();
      const days = Math.floor((now - since) / (1000 * 60 * 60 * 24));
      return {
        id: r.id,
        wallet: r.wallet,
        username: r.username,
        name: r.display_name,
        days: days,
        neverGhost: r.last_ghost_at === null
      };
    }),
    topTippers: topTippers.map(r => ({
      wallet: r.wallet,
      username: r.username,
      totalTipped: r.totalTipped
    }))
  });
});

// Spending
app.get('/api/spending', (req, res) => {
  const { buyer } = req.query;
  if (buyer) {
    res.json({ buyer, totalSpent: getSpending(buyer) });
  } else {
    const all = db.prepare(`
      SELECT sender_wallet as wallet, SUM(amount) as total FROM transactions WHERE status = 'confirmed' GROUP BY sender_wallet
    `).all();
    const obj = {};
    all.forEach(r => obj[r.wallet] = r.total);
    res.json(obj);
  }
});

// Price
app.get('/api/price', async (req, res) => {
  const price = await fetchCoinGeckoPrice();
  res.json({ success: true, price: price.price, change24h: price.change, source: 'coingecko' });
});

// TVL = Treasury wallet CPHY balance × current price
app.get('/api/tvl', async (req, res) => {
  try {
    const { checkTokenBalance, TOKEN_CONFIG } = require('./tx-verifier');
    const price = await fetchCoinGeckoPrice();
    const balance = await checkTokenBalance(TREASURY_WALLET, 0);
    const tvl = balance.balance * price.price;
    res.json({
      success: true,
      tvl,
      balance: balance.balance,
      price: price.price,
      treasury: TREASURY_WALLET
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to calculate TVL: ' + err.message });
  }
});

// Upgrade fund
app.get('/api/upgrade-fund', (req, res) => {
  const fund = db.prepare('SELECT * FROM upgrade_fund WHERE id = 1').get();
  const tank = loadTankState();
  const nextLevel = TANK_CONFIG.levels.find(l => l.level === (tank.level || 1) + 1);

  res.json({
    currentLevel: fund.current_level,
    currentAmount: fund.current_amount,
    targetAmount: nextLevel ? nextLevel.cost : 0,
    progress: nextLevel ? Math.min(100, Math.round((fund.current_amount / nextLevel.cost) * 100)) : 100
  });
});

// ================================================================
// TIPPING
// ================================================================

// Send tip
app.post('/api/tip/send', async (req, res) => {
  const { sender, recipient, amount, txHash } = req.body;
  if (!sender || !recipient || !amount || !txHash) {
    return res.status(400).json({ error: 'sender, recipient, amount, and txHash required' });
  }
  if (!hasFish(sender)) {
    return res.status(403).json({ error: 'Fish required. Buy a fish before interacting.' });
  }
  if (sender === recipient) {
    return res.status(400).json({ error: 'Cannot tip yourself' });
  }

  // Dev test bypass
  if (!DEV_TEST_ENABLED || req.headers['x-dev-test'] !== 'true') {
    // Verify the transaction exists and is valid
    const { verifyTransaction } = require('./tx-verifier');
    const result = await verifyTransaction(txHash, parseFloat(amount));
    if (!result.valid) {
      return res.status(400).json({ error: 'Transaction verification failed: ' + result.error });
    }
  }

  const tipAmount = parseFloat(amount);
  if (tipAmount < 1) {
    return res.status(400).json({ error: 'Minimum tip is 1 CPHY' });
  }

  // Record the tip
  recordTransaction(txHash, sender, recipient, tipAmount, 'tip', 'confirmed', { recipient });

  // Award badges for tipping
  const newBadges = checkBadges(sender, 'spend', { amount: tipAmount });

  // Get usernames for announcement
  const senderUser = getOrCreateUser(sender);
  const recipientUser = getOrCreateUser(recipient);
  const senderName = senderUser.username || sender.slice(0, 6) + '...' + sender.slice(-4);
  const recipientName = recipientUser.username || recipient.slice(0, 6) + '...' + recipient.slice(-4);

  // Announce in chat
  const announcement = `💸 ${senderName} tipped ${recipientName} ${tipAmount} CPHY!`;
  addChatMessage('system', 'System', announcement, true);

  // Emit to all clients and notify recipient
  try {
    const io = getIO();
    io.to('tank:global').emit('tip:received', {
      sender,
      recipient,
      amount: tipAmount,
      message: announcement
    });
    io.to(`user:${recipient}`).emit('tip:notification', {
      sender,
      amount: tipAmount,
      message: announcement
    });
  } catch (err) {
    // Socket.IO may not be initialized in tests
  }

  res.json({
    success: true,
    message: `Tipped ${tipAmount} CPHY to ${recipientName}`,
    newBadges
  });
});

// Tip history
app.get('/api/tip/history', (req, res) => {
  const { wallet } = req.query;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });

  const sent = db.prepare(`
    SELECT recipient_wallet as wallet, amount, created_at
    FROM transactions
    WHERE sender_wallet = ? AND type = 'tip' AND status = 'confirmed'
    ORDER BY created_at DESC
  `).all(wallet);

  const received = db.prepare(`
    SELECT sender_wallet as wallet, amount, created_at
    FROM transactions
    WHERE recipient_wallet = ? AND type = 'tip' AND status = 'confirmed'
    ORDER BY created_at DESC
  `).all(wallet);

  const totalSent = sent.reduce((sum, t) => sum + t.amount, 0);
  const totalReceived = received.reduce((sum, t) => sum + t.amount, 0);

  res.json({
    wallet,
    sent,
    received,
    totalSent,
    totalReceived,
    net: totalReceived - totalSent
  });
});

// ================================================================
// SOCKET.IO (WebSockets)
// ================================================================

const { Server } = require('socket.io');
let io = null;

function initSocketIO(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    transports: ['websocket', 'polling'] // fallback to polling
  });

  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    // Client joins room for their wallet (for DMs and personal notifications)
    socket.on('authenticate', (wallet) => {
      if (wallet) {
        socket.wallet = wallet;
        socket.join(`user:${wallet}`);
        console.log(`Wallet ${wallet.slice(0, 6)}... authenticated on socket ${socket.id}`);
      }
    });

    // Join tank global room
    socket.join('tank:global');

    // Handle DM room join
    socket.on('join_dm', (conversationId) => {
      socket.join(`dm:${conversationId}`);
    });

    socket.on('leave_dm', (conversationId) => {
      socket.leave(`dm:${conversationId}`);
    });

    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
    });
  });

  return io;
}

function getIO() {
  if (!io) throw new Error('Socket.IO not initialized');
  return io;
}

// ================================================================
// RATE LIMITING
// ================================================================

const requestCounts = new Map(); // ip -> { count, resetTime }
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX = 500; // 500 requests per minute for dev

// Clean endpoint rate limit: human scrubbing only, no API agents
const CLEAN_RATE_LIMITS = new Map(); // wallet -> lastCleanTimestamp

function rateLimitMiddleware(req, res, next) {
  const ip = req.ip || req.connection.remoteAddress || 'unknown';
  const now = Date.now();

  let record = requestCounts.get(ip);
  if (!record || now > record.resetTime) {
    record = { count: 0, resetTime: now + RATE_LIMIT_WINDOW };
    requestCounts.set(ip, record);
  }

  record.count++;

  res.setHeader('X-RateLimit-Limit', RATE_LIMIT_MAX);
  res.setHeader('X-RateLimit-Remaining', Math.max(0, RATE_LIMIT_MAX - record.count));

  if (record.count > RATE_LIMIT_MAX) {
    return res.status(429).json({
      error: 'Rate limit exceeded',
      retryAfter: Math.ceil((record.resetTime - now) / 1000)
    });
  }

  next();
}

// ================================================================
// REQUEST LOGGING
// ================================================================

function requestLogger(req, res, next) {
  const start = Date.now();
  const ip = req.ip || req.connection.remoteAddress;

  res.on('finish', () => {
    const duration = Date.now() - start;
    const log = {
      timestamp: new Date().toISOString(),
      method: req.method,
      path: req.path,
      ip: ip,
      status: res.statusCode,
      duration: duration + 'ms',
      userAgent: req.get('user-agent') || 'unknown'
    };

    // Log to SQLite
    try {
      db.prepare(`
        INSERT INTO request_logs (method, path, ip, status, duration_ms, user_agent, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(log.method, log.path, log.ip, log.status, duration, log.userAgent, log.timestamp);
    } catch (err) {
      // Table might not exist yet
    }

    console.log(`${log.timestamp} ${log.method} ${log.path} ${log.status} ${log.duration} ${log.ip}`);
  });

  next();
}

// Create request_logs table if not exists
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS request_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      method TEXT,
      path TEXT,
      ip TEXT,
      status INTEGER,
      duration_ms INTEGER,
      user_agent TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_logs_time ON request_logs(timestamp);
    CREATE INDEX IF NOT EXISTS idx_logs_ip ON request_logs(ip);
  `);
} catch (err) {
  console.log('Request logs table may already exist');
}

// ================================================================
// SEARCH
// ================================================================

// Search chat messages (public + DM)
app.get('/api/search', (req, res) => {
  const { q, sender, includeDms = 'false', wallet, type, limit = 20 } = req.query;
  // Allow short queries if sender or type filter is provided
  const minLen = (sender || type) ? 1 : 2;
  if (!q || q.length < minLen) {
    return res.status(400).json({ error: `Search query must be at least ${minLen} character${minLen > 1 ? 's' : ''}` });
  }

  try {
    const searchDms = includeDms === 'true' && wallet;

    // Resolve sender: could be username OR wallet address
    let senderWallet = null;
    if (sender) {
      const normalizedSender = sender.toLowerCase().trim();
      // Try as username first
      const userByName = db.prepare('SELECT wallet FROM users WHERE LOWER(username) = ?').get(normalizedSender);
      if (userByName) {
        senderWallet = userByName.wallet.toLowerCase();
      } else {
        // Assume it's a wallet address (or partial)
        senderWallet = normalizedSender;
      }
    }

    // Build FTS query - add prefix wildcards for partial matching
    const hasFtsSyntax = /\b(AND|OR|NOT|NEAR)\b|["*\-]/.test(q);
    let ftsQuery = hasFtsSyntax ? q : q.split(/\s+/).map(t => t + '*').join(' ');

    // If sender-only or type-only search (q is empty or *), query all messages from that sender/type
    const senderOnlySearch = senderWallet && (q === '*' || q === '');
    const typeOnlySearch = type && (q === '*' || q === '');

    let chatResults;
    if (senderOnlySearch || typeOnlySearch) {
      // Just filter by sender and/or type, no text search
      let whereClause = 'WHERE 1=1';
      const params = [];
      if (senderWallet) {
        whereClause += ' AND (LOWER(m.sender_wallet) = ? OR LOWER(m.sender_username) = ?)';
        params.push(senderWallet, sender.toLowerCase());
      }
      if (type) {
        whereClause += ' AND m.message_type = ?';
        params.push(type);
      }
      params.push(parseInt(limit));

      chatResults = db.prepare(`
        SELECT
          m.id,
          m.sender_wallet,
          m.sender_username,
          m.content,
          m.created_at,
          m.is_system,
          m.message_type,
          'public' as source
        FROM chat_messages m
        ${whereClause}
        ORDER BY m.created_at DESC
        LIMIT ?
      `).all(...params);
    } else if (senderWallet) {
      // Search with sender filter + optional type filter
      let typeFilter = '';
      const params = [ftsQuery, senderWallet, sender.toLowerCase()];
      if (type) {
        typeFilter = 'AND m.message_type = ?';
        params.push(type);
      }
      params.push(parseInt(limit));

      chatResults = db.prepare(`
        SELECT
          m.id,
          m.sender_wallet,
          m.sender_username,
          m.content,
          m.created_at,
          m.is_system,
          m.message_type,
          'public' as source
        FROM chat_search s
        JOIN chat_messages m ON s.message_id = m.id
        WHERE chat_search MATCH ?
          AND (LOWER(m.sender_wallet) = ? OR LOWER(m.sender_username) = ?)
          ${typeFilter}
        ORDER BY rank
        LIMIT ?
      `).all(...params);
    } else if (type) {
      // Type-only filter with text search
      chatResults = db.prepare(`
        SELECT
          m.id,
          m.sender_wallet,
          m.sender_username,
          m.content,
          m.created_at,
          m.is_system,
          m.message_type,
          'public' as source
        FROM chat_search s
        JOIN chat_messages m ON s.message_id = m.id
        WHERE chat_search MATCH ?
          AND m.message_type = ?
        ORDER BY rank
        LIMIT ?
      `).all(ftsQuery, type, parseInt(limit));
    } else {
      // No sender or type filter - pure FTS search
      chatResults = db.prepare(`
        SELECT
          m.id,
          m.sender_wallet,
          m.sender_username,
          m.content,
          m.created_at,
          m.is_system,
          m.message_type,
          'public' as source
        FROM chat_search s
        JOIN chat_messages m ON s.message_id = m.id
        WHERE chat_search MATCH ?
        ORDER BY rank
        LIMIT ?
      `).all(ftsQuery, parseInt(limit));
    }

    // Search DMs if requested
    let dmResults = [];
    if (searchDms) {
      const dmQuery = `%${q === '*' ? '' : q}%`;
      dmResults = db.prepare(`
        SELECT
          dm.id,
          dm.sender_wallet,
          u.username as sender_username,
          dm.content,
          dm.created_at,
          0 as is_system,
          'dm' as source,
          dm.conversation_id
        FROM dm_messages dm
        JOIN dm_conversations c ON dm.conversation_id = c.id
        LEFT JOIN users u ON dm.sender_wallet = u.wallet
        WHERE (c.user_a_wallet = ? OR c.user_b_wallet = ?)
          AND dm.content LIKE ?
        ORDER BY dm.created_at DESC
        LIMIT ?
      `).all(wallet.toLowerCase().trim(), wallet.toLowerCase().trim(), dmQuery, parseInt(limit));
    }

    const allResults = [...chatResults, ...dmResults]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, parseInt(limit));

    res.json({ success: true, query: q, count: allResults.length, results: allResults });
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: 'Search failed' });
  }
});

// Load messages around a specific ID (for jumping to context)
app.get('/api/chat/around', (req, res) => {
  const { aroundId, limit = 25 } = req.query;
  if (!aroundId) return res.status(400).json({ error: 'aroundId required' });

  const halfLimit = Math.floor(parseInt(limit) / 2);

  // Get messages before and after the target
  const before = db.prepare(`
    SELECT * FROM chat_messages
    WHERE id < ? AND is_pinned = FALSE
    ORDER BY id DESC
    LIMIT ?
  `).all(parseInt(aroundId), halfLimit);

  const target = db.prepare(`
    SELECT * FROM chat_messages WHERE id = ?
  `).get(parseInt(aroundId));

  const after = db.prepare(`
    SELECT * FROM chat_messages
    WHERE id > ? AND is_pinned = FALSE
    ORDER BY id ASC
    LIMIT ?
  `).all(parseInt(aroundId), halfLimit);

  // Combine: before (reversed) + target + after
  const messages = [...before.reverse(), ...(target ? [target] : []), ...after];
  const pinned = getActivePins();

  res.json({ messages, pinned, targetId: parseInt(aroundId) });
});

// ================================================================
// ADMIN ENDPOINTS
// ================================================================

function requireAdmin(req, res, next) {
  const adminWallet = req.body?.adminWallet || req.query?.adminWallet;
  if (!adminWallet) {
    return res.status(403).json({ error: 'Admin wallet required' });
  }

  const user = db.prepare('SELECT is_admin FROM users WHERE wallet = ?').get(adminWallet);
  if (!user || !user.is_admin) {
    return res.status(403).json({ error: 'Admin access required' });
  }

  next();
}

// Make first user admin (for setup)
app.post('/api/admin/promote', (req, res) => {
  const { wallet, secretKey } = req.body;
  // Simple secret key for initial setup
  if (secretKey !== process.env.ADMIN_SECRET) {
    return res.status(403).json({ error: 'Invalid secret' });
  }

  db.prepare('UPDATE users SET is_admin = TRUE WHERE wallet = ?').run(wallet);
  res.json({ success: true, message: 'Promoted to admin' });
});

// Admin: Ban user
app.post('/api/admin/ban', requireAdmin, (req, res) => {
  const { targetWallet, reason } = req.body;
  db.prepare('UPDATE users SET is_banned = TRUE, ban_reason = ? WHERE wallet = ?').run(reason || 'Banned by admin', targetWallet);
  res.json({ success: true, message: 'User banned' });
});

// Admin: Unban user
app.post('/api/admin/unban', requireAdmin, (req, res) => {
  const { targetWallet } = req.body;
  db.prepare('UPDATE users SET is_banned = FALSE, ban_reason = NULL WHERE wallet = ?').run(targetWallet);
  res.json({ success: true, message: 'User unbanned' });
});

// Admin: Delete message
app.post('/api/admin/delete-message', requireAdmin, (req, res) => {
  const { messageId } = req.body;
  db.prepare('DELETE FROM chat_messages WHERE id = ?').run(messageId);
  res.json({ success: true, message: 'Message deleted' });
});

// Admin: Server stats
app.get('/api/admin/stats', requireAdmin, (req, res) => {
  const stats = {
    users: db.prepare('SELECT COUNT(*) as c FROM users').get().c,
    activeToday: db.prepare("SELECT COUNT(*) as c FROM users WHERE last_active > datetime('now', '-1 day')").get().c,
    totalMessages: db.prepare('SELECT COUNT(*) as c FROM chat_messages').get().c,
    totalFish: db.prepare('SELECT COUNT(*) as c FROM fish').get().c,
    totalCphyLocked: db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE status = 'confirmed'").get().total,
    tankLevel: db.prepare('SELECT level FROM tank_state WHERE id = 1').get().level,
    totalTips: db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE type = 'tip' AND status = 'confirmed'").get().total,
    pendingTolls: db.prepare('SELECT COALESCE(SUM(pending_toll), 0) as total FROM chat_tolls').get().total,
    bannedUsers: db.prepare('SELECT COUNT(*) as c FROM users WHERE is_banned = TRUE').get().c
  };

  res.json(stats);
});

// Admin: Recent logs
app.get('/api/admin/logs', requireAdmin, (req, res) => {
  const { limit = 100 } = req.query;
  const logs = db.prepare(`
    SELECT * FROM request_logs ORDER BY timestamp DESC LIMIT ?
  `).all(parseInt(limit));

  res.json({ logs });
});

// Admin: User list
app.get('/api/admin/users', requireAdmin, (req, res) => {
  const { banned, limit = 50 } = req.query;
  let query = 'SELECT wallet, username, joined_at, last_active, is_banned, user_number FROM users';
  const params = [];

  if (banned === 'true') {
    query += ' WHERE is_banned = TRUE';
  }

  query += ' ORDER BY joined_at DESC LIMIT ?';
  params.push(parseInt(limit));

  const users = db.prepare(query).all(...params);
  res.json({ users, count: users.length });
});

// ================================================================
// DEV ENDPOINTS (Admin-only, for testing)
// ================================================================

const requireAdminDev = (req, res, next) => {
  // Dev test bypass: allow testing without admin auth
  if (DEV_TEST_ENABLED && req.headers['x-dev-test'] === 'true') {
    console.log('[Dev] Admin bypass for', req.path);
    return next();
  }

  const wallet = req.body?.wallet || req.query?.adminWallet;
  if (!wallet) return res.status(400).json({ error: 'wallet required' });
  const user = db.prepare('SELECT is_admin FROM users WHERE wallet = ?').get(wallet.toLowerCase().trim());
  if (!user?.is_admin) return res.status(403).json({ error: 'Admin required' });
  next();
};

// Dev: Set tank cleanliness
app.post('/api/dev/set-cleanliness', requireAdminDev, (req, res) => {
  const { cleanliness } = req.body;
  const clean = parseInt(cleanliness) || 0;
  db.prepare('UPDATE tank_state SET cleanliness = ? WHERE id = 1').run(Math.max(0, Math.min(100, clean)));
  res.json({ success: true, cleanliness: clean });
});

// Dev: Set fish hunger
app.post('/api/dev/set-hunger', requireAdminDev, (req, res) => {
  const { wallet, hunger } = req.body;
  const h = parseFloat(hunger) || 0;
  const target = wallet?.toLowerCase().trim();

  const stateExpr = `CASE
    WHEN ? > 75 THEN 'healthy'
    WHEN ? >= 50 THEN 'sluggish'
    WHEN ? >= 25 THEN 'pale'
    ELSE 'ghost'
  END`;

  if (target) {
    db.prepare(`UPDATE fish SET hunger = ?, state = ${stateExpr} WHERE owner_wallet = ?`)
      .run(h, h, h, h, target);
  } else {
    db.prepare(`UPDATE fish SET hunger = ?, state = ${stateExpr}`)
      .run(h, h, h, h);
  }

  res.json({ success: true, hunger: h, target: target || 'all' });
});

// ================================================================
// SCHEDULED EVENTS (DB-backed only)
// ================================================================

// Dev: Create scheduled event (replaces any existing active event)
app.post('/api/dev/create-event', requireAdminDev, (req, res) => {
  const { name, description, duration, collectibleId, collectibleName } = req.body;

  if (!name || !duration) {
    return res.status(400).json({ error: 'name and duration (minutes) required' });
  }

  // Deactivate all existing events first (only one at a time)
  db.prepare('UPDATE events SET is_active = FALSE WHERE is_active = TRUE').run();

  const eventId = `scheduled-${Date.now()}`;
  const startDate = new Date().toISOString();
  const endDate = new Date(Date.now() + duration * 60 * 1000).toISOString();

  db.prepare(`
    INSERT INTO events (id, name, type, description, start_date, end_date, collectible_id, collectible_name, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(eventId, name, 'scheduled', description || name, startDate, endDate, collectibleId || null, collectibleName || null);

  const announcement = `🎉 ${name} event started! Duration: ${duration} minutes`;
  addChatMessage('system', 'System', announcement, true);

  try {
    const io = getIO();
    io.to('tank:global').emit('event:start', { type: 'scheduled', name, description, duration });
  } catch (err) {}

  res.json({ success: true, event: { id: eventId, name, duration, startDate, endDate } });
});

// Dev: Delete current active event
app.post('/api/dev/delete-event', requireAdminDev, (req, res) => {
  const result = db.prepare('UPDATE events SET is_active = FALSE WHERE is_active = TRUE').run();
  res.json({ success: true, deactivated: result.changes });
});

// Dev: Clear chat
app.post('/api/dev/clear-chat', requireAdminDev, (req, res) => {
  db.prepare('DELETE FROM chat_messages').run();
  db.prepare('DELETE FROM chat_tolls').run();
  res.json({ success: true, message: 'Chat cleared' });
});

// Dev: Add fake chat messages
app.post('/api/dev/fake-chat', requireAdminDev, (req, res) => {
  const { count = 5 } = req.body;
  const fakeUsers = ['test_alice', 'test_bob', 'test_charlie', 'test_dave', 'test_eve'];
  const messages = ['Hello tank!', 'Nice fish!', 'Anyone want to trade?', 'CPHY to the moon!', 'How do I feed my fish?', 'This is awesome!', 'Test message', 'Hello world'];

  for (let i = 0; i < count; i++) {
    const user = fakeUsers[Math.floor(Math.random() * fakeUsers.length)];
    const msg = messages[Math.floor(Math.random() * messages.length)];
    const wallet = `dev_${user}_${Date.now()}_${i}`;
    getOrCreateUser(wallet);
    addChatMessage(wallet, user, msg, false);
  }

  res.json({ success: true, added: count });
});

// Dev: Reset tank state (keep users and fish)
app.post('/api/dev/reset', requireAdminDev, (req, res) => {
  db.prepare('UPDATE tank_state SET cleanliness = 100, level = 1 WHERE id = 1').run();
  res.json({ success: true, message: 'Tank state reset' });
});

// Dev: Add CPHY to wallet (test only, no real tx)
app.post('/api/dev/add-cphy', requireAdminDev, (req, res) => {
  const { targetWallet, amount } = req.body;
  if (!targetWallet || !amount) return res.status(400).json({ error: 'targetWallet and amount required' });

  const user = getOrCreateUser(targetWallet);
  const newBalance = (user.tank_coins || 0) + parseFloat(amount);
  db.prepare('UPDATE users SET tank_coins = ? WHERE wallet = ?').run(newBalance, targetWallet.toLowerCase().trim());

  res.json({ success: true, wallet: targetWallet, added: amount, newBalance });
});

// Dev: Reset user badges
app.post('/api/dev/reset-badges', requireAdminDev, (req, res) => {
  const { targetWallet } = req.body;
  if (!targetWallet) return res.status(400).json({ error: 'targetWallet required' });

  const wallet = targetWallet.toLowerCase().trim();

  // Clear earned badges
  const badgeDel = db.prepare('DELETE FROM user_badges WHERE wallet = ?').run(wallet);

  // Also clear stats so badges don't immediately reappear
  const user = getOrCreateUser(wallet);
  const profile = JSON.parse(user.profile_json || '{}');
  profile.stats = {};
  db.prepare('UPDATE users SET profile_json = ? WHERE wallet = ?').run(JSON.stringify(profile), wallet);

  res.json({
    success: true,
    message: 'Badges and stats reset for ' + targetWallet,
    badgesDeleted: badgeDel.changes,
    statsCleared: true
  });
});

// Dev: Spawn fish directly
app.post('/api/dev/spawn-fish', requireAdminDev, (req, res) => {
  const { ownerWallet, name, type = 'goldfish', color = '#FFD700' } = req.body;
  if (!ownerWallet) return res.status(400).json({ error: 'ownerWallet required' });

  const wallet = ownerWallet.toLowerCase().trim();
  getOrCreateUser(wallet);

  const fishId = `${type}-${Date.now()}`;
  const sizes = { goldfish: 20, guppy: 15, betta: 25, angelfish: 30, neon: 12 };
  const speeds = { goldfish: 2, guppy: 3, betta: 1.5, angelfish: 1.8, neon: 4 };

  db.prepare(`
    INSERT INTO fish (id, owner_wallet, name, custom_name, type, color, size, speed, hunger, health, state, value, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(fishId, wallet, name, name, type, color, sizes[type] || 20, speeds[type] || 2, 100, 100, 'healthy', 50, new Date().toISOString());

  res.json({ success: true, fishId, name });
});

// Dev: Kill all fish (set to ghost)
app.post('/api/dev/kill-all', requireAdminDev, (req, res) => {
  db.prepare('UPDATE fish SET hunger = 0, state = "ghost"').run();
  res.json({ success: true, message: 'All fish set to ghost state' });
});

// Dev: Remove all fish (DELETE them)
app.post('/api/dev/remove-all-fish', requireAdminDev, (req, res) => {
  const count = db.prepare('SELECT COUNT(*) as c FROM fish').get().c;
  db.prepare('DELETE FROM fish').run();
  res.json({ success: true, removed: count, message: `Removed ${count} fish from tank` });
});

// Dev: Upgrade tank directly
app.post('/api/dev/upgrade-tank', requireAdminDev, (req, res) => {
  const { level } = req.body;
  const tank = loadTankState();
  const maxLevel = TANK_CONFIG.levels.length;
  const requestedLevel = parseInt(level) || (tank.level || 1) + 1;
  const newLevel = Math.min(requestedLevel, maxLevel);

  if (newLevel === tank.level) {
    return res.json({ success: false, error: `Already at max level ${maxLevel}` });
  }

  saveTankState({ level: newLevel });

  const levelConfig = TANK_CONFIG.levels.find(l => l.level === newLevel);
  const levelName = levelConfig ? levelConfig.name : `Level ${newLevel}`;

  res.json({ success: true, level: newLevel, name: levelName });
});

// Dev: Downgrade tank
app.post('/api/dev/downgrade-tank', requireAdminDev, (req, res) => {
  const tank = loadTankState();
  const currentLevel = tank.level || 1;
  const newLevel = Math.max(1, currentLevel - 1);
  saveTankState({ level: newLevel });

  const levelConfig = TANK_CONFIG.levels.find(l => l.level === newLevel);
  const levelName = levelConfig ? levelConfig.name : `Level ${newLevel}`;

  res.json({ success: true, level: newLevel, name: levelName });
});

// Dev: Set upgrade fund amount
app.post('/api/dev/set-fund', requireAdminDev, (req, res) => {
  const { amount } = req.body;
  const fund = db.prepare('SELECT * FROM upgrade_fund WHERE id = 1').get();
  const newAmount = parseInt(amount) || 0;
  db.prepare('UPDATE upgrade_fund SET current_amount = ? WHERE id = 1').run(newAmount);
  res.json({ success: true, currentAmount: newAmount, targetAmount: fund?.target_amount || 100000 });
});

// Dev: Downgrade tank
app.post('/api/dev/downgrade-tank', requireAdminDev, (req, res) => {
  const tank = loadTankState();
  const currentLevel = tank.level || 1;
  const newLevel = Math.max(1, currentLevel - 1);
  saveTankState({ level: newLevel });

  const levelConfig = TANK_CONFIG.levels.find(l => l.level === newLevel);
  const levelName = levelConfig ? levelConfig.name : `Level ${newLevel}`;

  res.json({ success: true, level: newLevel, name: levelName });
});

// Dev: Heal all fish
app.post('/api/dev/heal-all', requireAdminDev, (req, res) => {
  db.prepare('UPDATE fish SET hunger = 100, health = 100, state = \'healthy\'').run();
  res.json({ success: true, message: 'All fish healed' });
});

// Dev: Set fish state
app.post('/api/dev/set-fish-state', requireAdminDev, (req, res) => {
  const { state, hunger } = req.body;
  if (!state) return res.status(400).json({ error: 'state required' });

  const h = hunger !== undefined ? hunger : (state === 'healthy' ? 100 : 50);
  db.prepare('UPDATE fish SET state = ?, hunger = ?').run(state, h);
  res.json({ success: true, message: `All fish set to ${state}` });
});

// Dev: Set fish hunger
app.post('/api/dev/set-hunger', requireAdminDev, (req, res) => {
  const { hunger } = req.body;
  const h = parseFloat(hunger) || 0;
  let state = 'healthy';
  if (h <= 0) state = 'ghost';
  else if (h < 25) state = 'pale';
  else if (h < 50) state = 'sluggish';

  db.prepare('UPDATE fish SET hunger = ?, state = ?').run(h, state);
  res.json({ success: true, hunger: h, state });
});

// Dev: Get current state (for debugging)
app.get('/api/dev/state', requireAdminDev, (req, res) => {
  const state = {
    tank: db.prepare('SELECT * FROM tank_state WHERE id = 1').get(),
    fishCount: db.prepare('SELECT COUNT(*) as c FROM fish').get().c,
    userCount: db.prepare('SELECT COUNT(*) as c FROM users').get().c,
    messageCount: db.prepare('SELECT COUNT(*) as c FROM chat_messages').get().c,
    pendingEvents: db.prepare('SELECT * FROM events WHERE is_active = 1 AND end_date > ?').all(new Date().toISOString())
  };
  res.json(state);
});

// ================================================================
// BACKUP SCRIPT
// ================================================================

function createBackup() {
  const backupDir = path.join(__dirname, 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(backupDir, `backup-${timestamp}.sqlite`);

  try {
    // Use SQLite's built-in backup
    db.backup(backupPath)
      .then(() => {
        console.log(`✅ Backup created: ${backupPath}`);
        // Clean up old backups (keep 7 days)
        cleanupOldBackups(backupDir);
      })
      .catch(err => {
        console.error('Backup failed:', err);
      });
  } catch (err) {
    console.error('Backup error:', err);
  }
}

function cleanupOldBackups(backupDir) {
  const files = fs.readdirSync(backupDir)
    .filter(f => f.startsWith('backup-') && f.endsWith('.sqlite'))
    .map(f => ({
      name: f,
      path: path.join(backupDir, f),
      mtime: fs.statSync(path.join(backupDir, f)).mtime
    }))
    .sort((a, b) => b.mtime - a.mtime);

  // Keep only last 7 backups
  const toDelete = files.slice(7);
  toDelete.forEach(f => {
    try {
      fs.unlinkSync(f.path);
      console.log(`🗑️  Deleted old backup: ${f.name}`);
    } catch (err) {
      console.error('Failed to delete old backup:', err);
    }
  });
}

// Daily backup at 3 AM
setInterval(() => {
  const now = new Date();
  if (now.getHours() === 3 && now.getMinutes() === 0) {
    createBackup();
  }
}, 60 * 1000); // Check every minute

console.log('✅ Phase 6: Production features loaded (rate limiting, logging, admin, backups, search)');

// ================================================================
// PERIODIC TASKS
// ================================================================

// Update fish states every minute
setInterval(() => {
  updateFishStates();
}, 60000);

// Check random events every 30 minutes
setInterval(() => {
  // Random events removed - only scheduled events via DB
}, 30 * 60 * 1000);

// ================================================================
// START SERVER
// ================================================================

const http = require('http');
const PORT = process.env.PORT || 3000;

const httpServer = http.createServer(app);
initSocketIO(httpServer);

// Skip listening in test mode (allows tests to import app without starting server)
if (process.env.TEST_MODE !== 'true') {
  httpServer.listen(PORT, () => {
    console.log(`CPHY Tank server running on http://localhost:${PORT}`);
    console.log(`Database: SQLite (${path.join(__dirname, 'database.sqlite')})`);
    console.log(`WebSockets: enabled`);
  });
}

module.exports = { app, getIO, httpServer };
