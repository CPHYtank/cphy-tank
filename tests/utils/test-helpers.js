const path = require('path');
const fs = require('fs');

let mockServer = null;
let app = null;

// Mock data paths
const TEST_STATE_PATH = path.join(__dirname, '../data/test-tank-state.json');
const TEST_CHAT_PATH = path.join(__dirname, '../data/test-chat.json');
const ORIGINAL_STATE_PATH = path.join(__dirname, '../../server/tank-state.json');
const ORIGINAL_CHAT_PATH = path.join(__dirname, '../../server/chat.json');
const ORIGINAL_SPENDING_PATH = path.join(__dirname, '../../server/spending.json');
const ORIGINAL_UPGRADE_FUND_PATH = path.join(__dirname, '../../server/upgrade-fund.json');

function createMockServer() {
  // Backup original data
  const stateData = fs.existsSync(ORIGINAL_STATE_PATH)
    ? fs.readFileSync(ORIGINAL_STATE_PATH, 'utf8')
    : JSON.stringify({ fish: [], tankLevel: 1, dirtiness: 0, lastCleaned: Date.now(), events: [] });

  const chatData = fs.existsSync(ORIGINAL_CHAT_PATH)
    ? fs.readFileSync(ORIGINAL_CHAT_PATH, 'utf8')
    : JSON.stringify({ messages: [], pins: [] });

  const spendingData = fs.existsSync(ORIGINAL_SPENDING_PATH)
    ? fs.readFileSync(ORIGINAL_SPENDING_PATH, 'utf8')
    : JSON.stringify({});

  const fundData = fs.existsSync(ORIGINAL_UPGRADE_FUND_PATH)
    ? fs.readFileSync(ORIGINAL_UPGRADE_FUND_PATH, 'utf8')
    : JSON.stringify({ currentLevel: 1, contributions: {}, targetAmount: 0, currentAmount: 0 });

  // Write test data
  fs.mkdirSync(path.dirname(TEST_STATE_PATH), { recursive: true });
  fs.writeFileSync(TEST_STATE_PATH, stateData);
  fs.writeFileSync(TEST_CHAT_PATH, chatData);

  return { stateData, chatData, spendingData, fundData };
}

function cleanupMockServer() {
  // Restore original data
  if (fs.existsSync(TEST_STATE_PATH)) {
    fs.unlinkSync(TEST_STATE_PATH);
  }
  if (fs.existsSync(TEST_CHAT_PATH)) {
    fs.unlinkSync(TEST_CHAT_PATH);
  }
}

function resetTestData() {
  const initialState = {
    items: [],
    totalValue: 0,
    tankLevel: 1,
    lastFed: null,
    communityFoodPool: 0,
    communityFoodOverflow: 0,
    dirtiness: 0,
    lastDirtUpdate: new Date().toISOString(),
    lastStateUpdate: new Date().toISOString(),
    createdAt: new Date().toISOString()
  };

  const initialChat = {
    messages: [],
    pins: []
  };

  const initialSpending = {};
  const initialUpgradeFund = { currentLevel: 1, contributions: {}, targetAmount: 0, currentAmount: 0 };

  fs.writeFileSync(ORIGINAL_STATE_PATH, JSON.stringify(initialState, null, 2));
  fs.writeFileSync(ORIGINAL_CHAT_PATH, JSON.stringify(initialChat, null, 2));
  fs.writeFileSync(ORIGINAL_SPENDING_PATH, JSON.stringify(initialSpending, null, 2));
  fs.writeFileSync(ORIGINAL_UPGRADE_FUND_PATH, JSON.stringify(initialUpgradeFund, null, 2));
}

function getTestData() {
  return {
    state: JSON.parse(fs.readFileSync(ORIGINAL_STATE_PATH, 'utf8')),
    chat: JSON.parse(fs.readFileSync(ORIGINAL_CHAT_PATH, 'utf8')),
    spending: JSON.parse(fs.readFileSync(ORIGINAL_SPENDING_PATH, 'utf8')),
    upgradeFund: JSON.parse(fs.readFileSync(ORIGINAL_UPGRADE_FUND_PATH, 'utf8'))
  };
}

function addTestFish(overrides = {}) {
  const data = getTestData();
  const fish = {
    id: `fish_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    owner: overrides.owner || 'test_wallet_123',
    name: overrides.name || 'TestFish',
    customName: overrides.customName || null,
    hunger: overrides.hunger !== undefined ? overrides.hunger : 100,
    health: overrides.health || 100,
    value: overrides.value || 100,
    createdAt: overrides.createdAt || Date.now(),
    state: overrides.state || 'healthy',
    color: overrides.color || '#FF6B6B',
    x: overrides.x !== undefined ? overrides.x : 400,
    y: overrides.y !== undefined ? overrides.y : 300,
    lastFed: overrides.lastFed || Date.now(),
    ...overrides
  };

  data.state.items.push(fish);
  fs.writeFileSync(ORIGINAL_STATE_PATH, JSON.stringify(data.state, null, 2));
  return fish;
}

module.exports = {
  createMockServer,
  cleanupMockServer,
  resetTestData,
  getTestData,
  addTestFish
};
