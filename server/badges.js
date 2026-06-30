// Badge definitions and tracking for CPHY Tank
// No Web3 — pure gameplay badges

const fs = require('fs');
const path = require('path');

const BADGES_FILE = path.join(__dirname, 'badges.json');
const USERS_FILE = path.join(__dirname, 'users.json');

// =========================
// BADGE DEFINITIONS
// =========================

const BADGE_DEFS = {
  // Milestone badges (one-time)
  first_fish: {
    name: '🐣 First Fish',
    description: 'Bought your first fish',
    type: 'milestone',
    check: (user) => user.stats.fishBought >= 1,
    once: true
  },
  founding_member: {
    name: '🌟 Founding Fish',
    description: 'One of the first 100 fish owners',
    type: 'milestone',
    check: (user, global) => user.stats.fishBought >= 1 && global.userCount <= 100,
    once: true
  },
  whale_come_aboard: {
    name: '🐋 Whale Come Aboard',
    description: 'First to buy the biggest fish',
    type: 'milestone',
    check: (user) => user.stats.biggestFishBought >= 1,
    once: true
  },
  icebreaker: {
    name: '💬 Icebreaker',
    description: 'First message in chat',
    type: 'milestone',
    check: (user) => user.stats.messages >= 1,
    once: true
  },
  lead_janitor: {
    name: '🧹 Lead Janitor',
    description: 'First person to clean the tank',
    type: 'milestone',
    check: (user) => user.stats.cleanSeconds >= 1,
    once: true
  },

  // Tiered badges: Feeding
  feeder_1: {
    name: '🥉 Well Fed I',
    description: 'Fed your fish 1 time',
    type: 'tier',
    track: 'feeds',
    threshold: 1
  },
  feeder_2: {
    name: '🥈 Well Fed II',
    description: 'Fed your fish 10 times',
    type: 'tier',
    track: 'feeds',
    threshold: 10
  },
  feeder_3: {
    name: '🥇 Well Fed III',
    description: 'Fed your fish 100 times',
    type: 'tier',
    track: 'feeds',
    threshold: 100
  },

  // Tiered badges: Chatting
  chatter_1: {
    name: '🥉 Gossip Guppy I',
    description: 'Sent 100 messages in chat',
    type: 'tier',
    track: 'messages',
    threshold: 100
  },
  chatter_2: {
    name: '🥈 Gossip Guppy II',
    description: 'Sent 1,000 messages in chat',
    type: 'tier',
    track: 'messages',
    threshold: 1000
  },
  chatter_3: {
    name: '🥇 Gossip Guppy III',
    description: 'Sent 10,000 messages in chat',
    type: 'tier',
    track: 'messages',
    threshold: 10000
  },

  // Tiered badges: Community feeding
  feeder_deep_1: {
    name: '🥉 Feeder of the Deep I',
    description: 'Gave 100 food to community bowl',
    type: 'tier',
    track: 'communityFood',
    threshold: 100
  },
  feeder_deep_2: {
    name: '🥈 Feeder of the Deep II',
    description: 'Gave 10,000 food to community bowl',
    type: 'tier',
    track: 'communityFood',
    threshold: 10000
  },
  feeder_deep_3: {
    name: '🥇 Feeder of the Deep III',
    description: 'Gave 100,000 food to community bowl',
    type: 'tier',
    track: 'communityFood',
    threshold: 100000
  },

  // Tiered badges: Survival (days without ghost state)
  survivor_1: {
    name: '🥉 Still Swimming I',
    description: 'Kept fish off ghost state for 7 days',
    type: 'tier',
    track: 'aliveStreakDays',
    threshold: 7
  },
  survivor_2: {
    name: '🥈 Still Swimming II',
    description: 'Kept fish off ghost state for 30 days',
    type: 'tier',
    track: 'aliveStreakDays',
    threshold: 30
  },
  survivor_3: {
    name: '🥇 Still Swimming III',
    description: 'Kept fish off ghost state for 90 days',
    type: 'tier',
    track: 'aliveStreakDays',
    threshold: 90
  },

  // Tiered badges: Cleaning
  algae_1: {
    name: '🥉 Algae Assassin I',
    description: 'Cleaned the tank for 1 minute',
    type: 'tier',
    track: 'cleanSeconds',
    threshold: 60
  },
  algae_2: {
    name: '🥈 Algae Assassin II',
    description: 'Cleaned the tank for 10 minutes',
    type: 'tier',
    track: 'cleanSeconds',
    threshold: 600
  },
  algae_3: {
    name: '🥇 Algae Assassin III',
    description: 'Cleaned the tank for 100 minutes',
    type: 'tier',
    track: 'cleanSeconds',
    threshold: 6000
  },

  // Tiered badges: Spending
  tycoon_1: {
    name: '🥉 Tank Tycoon I',
    description: 'Spent 10,000 CPHY total',
    type: 'tier',
    track: 'totalSpent',
    threshold: 10000
  },
  tycoon_2: {
    name: '🥈 Tank Tycoon II',
    description: 'Spent 100,000 CPHY total',
    type: 'tier',
    track: 'totalSpent',
    threshold: 100000
  },
  tycoon_3: {
    name: '🥇 Tank Tycoon III',
    description: 'Spent 1,000,000 CPHY total',
    type: 'tier',
    track: 'totalSpent',
    threshold: 1000000
  },
  event_hunter: {
    name: '🎉 Event Hunter',
    description: 'Claimed your first event collectible',
    type: 'milestone',
    check: (user) => (user.claimedEvents || []).length >= 1,
    once: true
  }
};

// Event badges (to be defined with events)
const EVENT_BADGES = {};

// =========================
// USER DATA
// =========================

function loadUsers() {
  if (fs.existsSync(USERS_FILE)) {
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  }
  return {};
}

function saveUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

function getOrCreateUser(wallet, users) {
  if (!users[wallet]) {
    users[wallet] = {
      wallet,
      joinedAt: new Date().toISOString(),
      userNumber: Object.keys(users).length + 1,
      collectibles: [],
      stats: {
        fishBought: 0,
        biggestFishBought: 0,
        feeds: 0,
        messages: 0,
        communityFood: 0,
        cleanSeconds: 0,
        aliveStreakDays: 0,
        totalSpent: 0,
        daysActive: 0,
        eventsJoined: 0
      }
    };
  }
  return users[wallet];
}

// =========================
// BADGE CHECKING
// =========================

function checkBadges(wallet, action, context = {}) {
  const users = loadUsers();
  const user = getOrCreateUser(wallet, users);
  const global = context.global || { userCount: Object.keys(users).length };
  const newBadges = [];

  // Update stats based on action
  updateStats(user, action, context);

  // Check each badge definition
  for (const [badgeId, def] of Object.entries(BADGE_DEFS)) {
    // Normalize collectibles to handle both strings and objects
    const earnedIds = user.collectibles.map(c => typeof c === 'string' ? c : c.id);
    if (earnedIds.includes(badgeId)) continue; // Already earned

    let earned = false;
    if (def.type === 'milestone') {
      earned = def.check(user, global);
    } else if (def.type === 'tier') {
      const statValue = user.stats[def.track] || 0;
      earned = statValue >= def.threshold;
    }

    if (earned) {
      user.collectibles.push(badgeId);
      newBadges.push({
        id: badgeId,
        name: def.name,
        description: def.description
      });
    }
  }

  saveUsers(users);
  return newBadges;
}

function updateStats(user, action, context) {
  const stats = user.stats;
  const { amount = 0, fishType, fishPrice, isBiggest = false } = context;

  switch (action) {
    case 'buy_fish':
      stats.fishBought++;
      if (isBiggest) stats.biggestFishBought++;
      stats.totalSpent += amount; // Track spending for tank tycoon
      break;
    case 'feed_individual':
      stats.feeds += 1;
      stats.totalSpent += 1; // 1 CPHY per individual feed
      break;
    case 'feed_community':
      stats.communityFood += amount;
      stats.totalSpent += amount; // amount = CPHY spent
      break;
    case 'chat':
      stats.messages += 1;
      break;
    case 'clean':
      stats.cleanSeconds += amount; // amount is seconds
      break;
    case 'spend':
      stats.totalSpent += amount;
      break;
    case 'claim_event':
      stats.eventsJoined += 1;
      break;
  }
}

// =========================
// GLOBAL FIRSTS (Atomic Checks)
// =========================

const GLOBAL_FIRSTS_FILE = path.join(__dirname, 'global-firsts.json');

function loadGlobalFirsts() {
  if (fs.existsSync(GLOBAL_FIRSTS_FILE)) {
    return JSON.parse(fs.readFileSync(GLOBAL_FIRSTS_FILE, 'utf8'));
  }
  return {
    first_fish: false,
    icebreaker: false,
    lead_janitor: false,
    whale_come_aboard: false
  };
}

function saveGlobalFirsts(firsts) {
  fs.writeFileSync(GLOBAL_FIRSTS_FILE, JSON.stringify(firsts, null, 2));
}

// For race-condition safety: check if badge already awarded globally
function isGlobalFirstTaken(badgeId) {
  const firsts = loadGlobalFirsts();
  return firsts[badgeId] === true;
}

function markGlobalFirstTaken(badgeId) {
  const firsts = loadGlobalFirsts();
  firsts[badgeId] = true;
  saveGlobalFirsts(firsts);
}

// =========================
// USER INFO ENDPOINT
// =========================

function getUserInfo(wallet) {
  const users = loadUsers();
  const user = getOrCreateUser(wallet, users);

  // Enrich collectibles with full badge definitions
  const enriched = user.collectibles.map(id => {
    const def = BADGE_DEFS[id];
    if (def) {
      return {
        id,
        name: def.name,
        description: def.description,
        type: def.type,
        track: def.track,
        threshold: def.threshold
      };
    }
    // Check if it's an event collectible
    const eventCollectible = user.eventCollectibles?.find(c => c.id === id);
    if (eventCollectible) {
      return {
        id,
        name: eventCollectible.name,
        description: eventCollectible.description,
        type: eventCollectible.type || 'event',
        eventId: eventCollectible.eventId
      };
    }
    return {
      id,
      name: id,
      description: '',
      type: 'unknown'
    };
  });

  return {
    ...user,
    collectibles: enriched
  };
}

function getUserStats(wallet) {
  const users = loadUsers();
  const user = getOrCreateUser(wallet, users);
  return user.stats;
}

// =========================
// EXPORTS
// =========================

module.exports = {
  BADGE_DEFS,
  checkBadges,
  updateStats,
  loadUsers,
  saveUsers,
  getOrCreateUser,
  getUserInfo,
  getUserStats,
  loadGlobalFirsts,
  saveGlobalFirsts,
  isGlobalFirstTaken,
  markGlobalFirstTaken
};
