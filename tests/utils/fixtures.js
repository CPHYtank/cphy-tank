// Test Fixtures — Seed data matching ACTUAL schema.sql
const { createTestDb } = require('./test-server');

function createUser(wallet, overrides = {}, db) {
  const database = db || getDb();
  const stmt = database.prepare(`
    INSERT INTO users (wallet, username, user_number, tank_coins, is_admin, is_banned, ban_reason, joined_at, last_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
  `);
  const num = overrides.userNumber || Math.floor(Math.random() * 100000);
  stmt.run(wallet, overrides.username || null, num, overrides.tankCoins || 0,
    overrides.isAdmin ? 1 : 0, overrides.isBanned ? 1 : 0, overrides.ban_reason || null);
  return database.prepare('SELECT * FROM users WHERE wallet = ?').get(wallet);
}

function createFish(id, owner, overrides = {}, db) {
  const database = db || getDb();
  const stmt = database.prepare(`
    INSERT INTO fish (id, owner_wallet, name, custom_name, type, color, size, speed, hunger, health, state, value, created_at, last_fed)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
  `);
  stmt.run(id, owner, overrides.name || 'Goldfish', overrides.customName || null,
    overrides.type || 'goldfish', overrides.color || '#FFD700', overrides.size || 1,
    overrides.speed || 1.0, overrides.hunger !== undefined ? overrides.hunger : 100,
    overrides.health || 100, overrides.state || 'healthy', overrides.value || 100);
  return database.prepare('SELECT * FROM fish WHERE id = ?').get(id);
}

function createChatMessage(id, wallet, content, overrides = {}, db) {
  const database = db || getDb();
  const stmt = database.prepare(`
    INSERT INTO chat_messages (id, sender_wallet, sender_username, content, is_system, is_pinned, pin_tier, pin_expires_at, reply_to_id, reactions_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', ?), ?, ?)
  `);
  const timeOffset = overrides.timeOffset || '+1 hour';
  stmt.run(id, wallet, overrides.username || wallet, content,
    overrides.isSystem ? 1 : 0, overrides.isPinned ? 1 : 0,
    overrides.pinTier || null, timeOffset,
    overrides.replyToId || null, JSON.stringify(overrides.reactions || {}));
  return database.prepare('SELECT * FROM chat_messages WHERE id = ?').get(id);
}

function createTransaction(id, sender, recipient, amount, type, overrides = {}, db) {
  const database = db || getDb();
  const stmt = database.prepare(`
    INSERT INTO transactions (tx_hash, sender_wallet, recipient_wallet, amount, type, status, created_at, confirmed_at, metadata_json)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now', ?), datetime('now', ?), ?)
  `);
  const timeOffset = overrides.timeOffset || '0 seconds';
  const confirmedOffset = overrides.status === 'confirmed' ? timeOffset : null;
  const txHash = overrides.txHash || `0x${Date.now().toString(16)}${Math.floor(Math.random() * 1000000).toString(16)}`;
  const result = stmt.run(
    txHash, sender, recipient,
    amount, type, overrides.status || 'confirmed', timeOffset, confirmedOffset,
    JSON.stringify(overrides.metadata || {})
  );
  // Return the inserted row
  return database.prepare('SELECT * FROM transactions WHERE id = ?').get(result.lastInsertRowid);
}

function createChatToll(wallet, overrides = {}, db) {
  const database = db || getDb();
  const stmt = database.prepare(`
    INSERT INTO chat_tolls (wallet, messages_count, toll_paid, pending_toll, is_delinquent, delinquent_since)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  stmt.run(wallet, overrides.messagesCount || 0, overrides.tollPaid || 0,
    overrides.pendingToll || 0, overrides.isDelinquent ? 1 : 0,
    overrides.delinquentSince || null);
  return database.prepare('SELECT * FROM chat_tolls WHERE wallet = ?').get(wallet);
}

function createFriendship(requester, recipient, overrides = {}, db) {
  const database = db || getDb();
  const stmt = database.prepare(`
    INSERT INTO friends (requester_wallet, recipient_wallet, status, created_at, accepted_at)
    VALUES (?, ?, ?, datetime('now', ?), ?)
  `);
  const acceptedAt = overrides.status === 'accepted' ? new Date().toISOString() : null;
  stmt.run(requester, recipient, overrides.status || 'pending',
    overrides.timeOffset || '0 seconds', acceptedAt);
  return database.prepare('SELECT * FROM friends WHERE requester_wallet = ? AND recipient_wallet = ?').get(requester, recipient);
}

function createDMConversation(userA, userB, overrides = {}, db) {
  const database = db || getDb();
  const stmt = database.prepare(`
    INSERT INTO dm_conversations (user_a_wallet, user_b_wallet, created_at, last_message_at)
    VALUES (?, ?, datetime('now', ?), ?)
  `);
  stmt.run(userA, userB, overrides.timeOffset || '0 seconds', overrides.lastMessageAt || null);
  return database.prepare('SELECT * FROM dm_conversations WHERE user_a_wallet = ? AND user_b_wallet = ?').get(userA, userB);
}

function createDMMessage(conversationId, sender, content, overrides = {}, db) {
  const database = db || getDb();
  const stmt = database.prepare(`
    INSERT INTO dm_messages (conversation_id, sender_wallet, content, created_at, is_read)
    VALUES (?, ?, ?, datetime('now', ?), ?)
  `);
  const result = stmt.run(conversationId, sender, content, overrides.timeOffset || '0 seconds', overrides.isRead ? 1 : 0);
  return database.prepare('SELECT * FROM dm_messages WHERE id = ?').get(result.lastInsertRowid);
}

function createUserBadge(wallet, badgeId, overrides = {}, db) {
  const database = db || getDb();
  const stmt = database.prepare(`
    INSERT INTO user_badges (wallet, badge_id, awarded_at)
    VALUES (?, ?, datetime('now', ?))
  `);
  stmt.run(wallet, badgeId, overrides.timeOffset || '0 seconds');
  return database.prepare('SELECT * FROM user_badges WHERE wallet = ? AND badge_id = ?').get(wallet, badgeId);
}

function createSpentTx(wallet, txHash, type = 'chat', db) {
  const database = db || getDb();
  const stmt = database.prepare(`
    INSERT INTO spent_txs (tx_hash, wallet, type)
    VALUES (?, ?, ?)
  `);
  stmt.run(txHash, wallet, type);
  return database.prepare('SELECT * FROM spent_txs WHERE tx_hash = ?').get(txHash);
}

function createTankState(overrides = {}, db) {
  const database = db || getDb();
  const stmt = database.prepare(`
    INSERT INTO tank_state (id, level, total_value, cleanliness, community_food_pool, community_food_overflow, last_fed, last_cleanliness_update, last_state_update, created_at)
    VALUES (1, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'), datetime('now'))
  `);
  stmt.run(overrides.level || 1, overrides.totalValue || 0, overrides.cleanliness || 100,
    overrides.communityFoodPool || 0, overrides.communityFoodOverflow || 0, overrides.lastFed || null);
  return database.prepare('SELECT * FROM tank_state WHERE id = 1').get();
}

function createUpgradeFund(overrides = {}, db) {
  const database = db || getDb();
  const stmt = database.prepare(`
    INSERT INTO upgrade_fund (id, current_level, current_amount, target_amount, updated_at)
    VALUES (1, ?, ?, ?, datetime('now'))
  `);
  stmt.run(overrides.currentLevel || 1, overrides.currentAmount || 0, overrides.targetAmount || 0);
  return database.prepare('SELECT * FROM upgrade_fund WHERE id = 1').get();
}

function seedFullScenario(db) {
  const database = db || getDb();

  const user1 = createUser('user_1', { username: 'Alice', userNumber: 1, tankCoins: 1000 }, database);
  const user2 = createUser('user_2', { username: 'Bob', userNumber: 2, tankCoins: 500 }, database);
  const user3 = createUser('user_3', { username: 'Charlie', userNumber: 3, tankCoins: 200 }, database);
  const admin = createUser('admin_1', { username: 'Admin', userNumber: 999, isAdmin: true }, database);
  const systemUser = createUser('system', { username: 'System', userNumber: 998 }, database);

  const fish1 = createFish('fish_1', 'user_1', { name: 'Goldie', customName: 'Goldie', value: 100, hunger: 80 }, database);
  const fish2 = createFish('fish_2', 'user_2', { name: 'Bubbles', customName: 'Bubbles', value: 200, hunger: 60 }, database);
  const fish3 = createFish('fish_3', 'user_3', { name: 'Swimmy', value: 50, hunger: 90, state: 'sluggish' }, database);

  const msg1 = createChatMessage(1, 'user_1', 'Hello tank!', { username: 'Alice' }, database);
  const msg2 = createChatMessage(2, 'user_2', 'Hi Alice!', { username: 'Bob' }, database);
  const msg3 = createChatMessage(3, 'user_1', 'Anyone want to trade?', { username: 'Alice' }, database);
  const sysMsg = createChatMessage(4, 'system', 'Welcome to the tank!', { username: 'System', isSystem: true }, database);

  const tx1 = createTransaction(1, 'user_1', 'system', 100, 'buy', { status: 'confirmed', txHash: '0xabc123' }, database);
  const tx2 = createTransaction(2, 'user_2', 'system', 200, 'buy', { status: 'confirmed', txHash: '0xdef456' }, database);
  const tip1 = createTransaction(3, 'user_1', 'user_2', 50, 'tip', { status: 'confirmed', txHash: '0x789tip' }, database);

  const toll1 = createChatToll('user_1', { messagesCount: 3, pendingToll: 1 }, database);

  const friend1 = createFriendship('user_1', 'user_2', { status: 'accepted' }, database);
  const friend2 = createFriendship('user_2', 'user_3', { status: 'pending' }, database);

  const dmConv = createDMConversation('user_1', 'user_2', {}, database);
  const dm1 = createDMMessage(dmConv.id, 'user_1', 'Hey Bob!', {}, database);
  const dm2 = createDMMessage(dmConv.id, 'user_2', 'Hi Alice!', {}, database);

  const badge1 = createUserBadge('user_1', 'first_fish', {}, database);
  const badge2 = createUserBadge('user_1', 'socialite', {}, database);

  const tankState = createTankState({ level: 2, totalValue: 350, cleanliness: 75 }, database);
  const fund = createUpgradeFund({ currentLevel: 2, currentAmount: 500, targetAmount: 1000 }, database);

  return {
    users: { user1, user2, user3, admin, systemUser },
    fish: { fish1, fish2, fish3 },
    messages: { msg1, msg2, msg3, sysMsg },
    transactions: { tx1, tx2, tip1 },
    tolls: { toll1 },
    friendships: { friend1, friend2 },
    dmConversations: { dmConv },
    dmMessages: { dm1, dm2 },
    badges: { badge1, badge2 },
    tankState,
    upgradeFund: fund
  };
}

let defaultDb = null;
function getDb() {
  if (!defaultDb) {
    defaultDb = createTestDb();
  }
  return defaultDb;
}
function resetDefaultDb() {
  if (defaultDb) {
    defaultDb.close();
    defaultDb = null;
  }
}

module.exports = {
  createUser, createFish, createChatMessage, createTransaction, createChatToll,
  createFriendship, createDMConversation, createDMMessage, createUserBadge,
  createSpentTx, createTankState, createUpgradeFund, seedFullScenario, resetDefaultDb
};
