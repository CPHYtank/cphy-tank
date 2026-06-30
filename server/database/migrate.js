// CPHY Tank — JSON to SQLite Migration Script
// One-time run. Backs up JSON files before migrating.

const fs = require('fs');
const path = require('path');
const { getDb, initSchema, transaction } = require('../db');

const SERVER_DIR = path.resolve(__dirname, '..');
const BACKUP_DIR = path.join(SERVER_DIR, 'backups', new Date().toISOString().replace(/[:.]/g, '-'));

function loadJson(filename) {
  const filepath = path.join(SERVER_DIR, filename);
  if (!fs.existsSync(filepath)) {
    console.log(`  ⚠️ ${filename} not found, skipping`);
    return null;
  }
  return JSON.parse(fs.readFileSync(filepath, 'utf8'));
}

function backupFile(filename) {
  const src = path.join(SERVER_DIR, filename);
  const dest = path.join(BACKUP_DIR, filename);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
  }
}

function migrate() {
  console.log('🚀 Starting CPHY Tank migration to SQLite\n');

  // Create backup directory
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  console.log(`📁 Backups saved to: ${BACKUP_DIR}\n`);

  // Initialize database schema
  console.log('📐 Initializing schema...');
  initSchema();

  const db = getDb();

  // Backup all JSON files
  const jsonFiles = [
    'tank-state.json', 'users.json', 'chat.json', 'events.json',
    'spending.json', 'spent-txs.json', 'upgrade-fund.json', 'faucet-log.json'
  ];
  jsonFiles.forEach(backupFile);

  // ==========================================================================
  // MIGRATE USERS
  // ==========================================================================
  console.log('\n👤 Migrating users...');
  const usersData = loadJson('users.json');
  if (usersData) {
    const insertUser = db.prepare(`
      INSERT OR REPLACE INTO users (wallet, joined_at, user_number, profile_json)
      VALUES (?, ?, ?, ?)
    `);
    const insertBadge = db.prepare(`
      INSERT OR IGNORE INTO user_badges (wallet, badge_id, awarded_at)
      VALUES (?, ?, ?)
    `);

    const migrateUsers = transaction(() => {
      Object.entries(usersData).forEach(([wallet, user]) => {
        // Build profile JSON from stats and extra fields
        const profile = {
          stats: user.stats || {},
          claimedEvents: user.claimedEvents || [],
          eventCollectibles: user.eventCollectibles || []
        };

        insertUser.run(
          wallet,
          user.joinedAt || new Date().toISOString(),
          user.userNumber || null,
          JSON.stringify(profile)
        );

        // Migrate collectibles to user_badges
        const collectibles = user.collectibles || [];
        collectibles.forEach(badgeId => {
          const badgeIdStr = typeof badgeId === 'string' ? badgeId : badgeId.id;
          insertBadge.run(wallet, badgeIdStr, user.joinedAt || new Date().toISOString());
        });
      });
    });

    migrateUsers();
    console.log(`  ✅ Migrated ${Object.keys(usersData).length} users`);
  }

  // ==========================================================================
  // MIGRATE FISH
  // ==========================================================================
  console.log('\n🐟 Migrating fish...');
  const tankState = loadJson('tank-state.json');
  if (tankState && tankState.items) {
    const insertFish = db.prepare(`
      INSERT OR REPLACE INTO fish (
        id, owner_wallet, name, custom_name, type, color, size, speed,
        hunger, health, state, created_at, last_fed, value
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const fishItems = tankState.items.filter(item => item.type === 'fish');

    const migrateFish = transaction(() => {
      fishItems.forEach(fish => {
        insertFish.run(
          fish.instanceId || fish.id || `${fish.type}-${Date.now()}`,
          fish.buyer || 'anonymous',
          fish.name || fish.type,
          fish.customName || null,
          fish.type || 'fish',
          fish.color || null,
          fish.size || null,
          fish.speed || null,
          fish.hunger !== undefined ? fish.hunger : 100,
          fish.health !== undefined ? fish.health : 100,
          fish.state || 'healthy',
          fish.purchasedAt || new Date().toISOString(),
          fish.lastFed || null,
          fish.price || fish.value || 0
        );
      });
    });

    migrateFish();
    console.log(`  ✅ Migrated ${fishItems.length} fish`);
  }

  // ==========================================================================
  // MIGRATE TANK STATE
  // ==========================================================================
  console.log('\n🌊 Migrating tank state...');
  if (tankState) {
    db.prepare(`
      UPDATE tank_state SET
        level = ?,
        total_value = ?,
        cleanliness = ?,
        community_food_pool = ?,
        community_food_overflow = ?,
        last_fed = ?,
        last_cleanliness_update = ?,
        last_state_update = ?,
        created_at = ?
      WHERE id = 1
    `).run(
      tankState.tankLevel || 1,
      tankState.totalValue || 0,
      tankState.cleanliness !== undefined ? tankState.cleanliness : 100,
      tankState.communityFoodPool || 0,
      tankState.communityFoodOverflow || 0,
      tankState.lastFed || null,
      tankState.lastCleanlinessUpdate || new Date().toISOString(),
      tankState.lastStateUpdate || new Date().toISOString(),
      tankState.createdAt || new Date().toISOString()
    );
    console.log(`  ✅ Migrated tank state (level ${tankState.tankLevel || 1})`);
  }

  // ==========================================================================
  // MIGRATE CHAT MESSAGES
  // ==========================================================================
  console.log('\n💬 Migrating chat messages...');
  const chatData = loadJson('chat.json');
  if (chatData && chatData.messages) {
    // First, ensure all unique sender wallets exist in users table
    // (some chat senders may not be in users.json)
    const uniqueSenders = new Set();
    chatData.messages.forEach(msg => {
      const wallet = msg.user === 'System' ? 'system' : (msg.user || 'anonymous');
      uniqueSenders.add(wallet);
    });

    const insertMissingUser = db.prepare(`
      INSERT OR IGNORE INTO users (wallet, joined_at, user_number, profile_json)
      VALUES (?, ?, ?, ?)
    `);

    uniqueSenders.forEach((wallet, idx) => {
      insertMissingUser.run(
        wallet,
        new Date().toISOString(),
        1000 + idx, // high number to avoid conflicts
        '{}'
      );
    });

    const insertMsg = db.prepare(`
      INSERT INTO chat_messages (id, sender_wallet, sender_username, content, created_at, is_system)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const migrateChat = transaction(() => {
      chatData.messages.forEach(msg => {
        const isSystem = msg.user === 'System';
        insertMsg.run(
          parseInt(msg.id) || null,  // Let SQLite autoincrement if parse fails
          isSystem ? 'system' : (msg.user || 'anonymous'),
          msg.user || 'anonymous',
          msg.message || msg.content || '',
          msg.timestamp || new Date().toISOString(),
          isSystem ? 1 : 0
        );
      });
    });

    migrateChat();
    console.log(`  ✅ Migrated ${chatData.messages.length} chat messages`);
  }

  // ==========================================================================
  // MIGRATE EVENTS
  // ==========================================================================
  console.log('\n🎉 Migrating events...');
  const eventsData = loadJson('events.json');
  if (eventsData && eventsData.events) {
    const insertEvent = db.prepare(`
      INSERT OR REPLACE INTO events (id, name, type, description, start_date, end_date, collectible_id, collectible_name, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const migrateEvents = transaction(() => {
      eventsData.events.forEach(evt => {
        insertEvent.run(
          evt.id,
          evt.name,
          'scheduled',
          evt.description || '',
          evt.startDate || new Date().toISOString(),
          evt.endDate || new Date().toISOString(),
          evt.collectibleId || null,
          evt.collectibleName || null,
          1
        );
      });
    });

    migrateEvents();
    console.log(`  ✅ Migrated ${eventsData.events.length} events`);
  }

  // ==========================================================================
  // MIGRATE USER EVENT CLAIMS (from users.json)
  // ==========================================================================
  console.log('\n🏅 Migrating event claims...');
  if (usersData) {
    const insertClaim = db.prepare(`
      INSERT OR IGNORE INTO user_event_claims (wallet, event_id, claimed_at)
      VALUES (?, ?, ?)
    `);

    const migrateClaims = transaction(() => {
      Object.entries(usersData).forEach(([wallet, user]) => {
        const claimed = user.claimedEvents || [];
        claimed.forEach(eventId => {
          insertClaim.run(wallet, eventId, user.joinedAt || new Date().toISOString());
        });
      });
    });

    migrateClaims();
    console.log(`  ✅ Migrated event claims`);
  }

  // ==========================================================================
  // MIGRATE SPENT TX HASHES
  // ==========================================================================
  console.log('\n🔒 Migrating spent transaction hashes...');
  const spentTxs = loadJson('spent-txs.json');
  if (spentTxs && Array.isArray(spentTxs)) {
    const insertSpent = db.prepare(`
      INSERT OR IGNORE INTO spent_txs (tx_hash, wallet, used_at, type)
      VALUES (?, ?, ?, ?)
    `);

    const migrateSpent = transaction(() => {
      spentTxs.forEach(txHash => {
        insertSpent.run(txHash, 'unknown', new Date().toISOString(), 'unknown');
      });
    });

    migrateSpent();
    console.log(`  ✅ Migrated ${spentTxs.length} spent tx hashes`);
  }

  // ==========================================================================
  // MIGRATE UPGRADE FUND
  // ==========================================================================
  console.log('\n⬆️  Migrating upgrade fund...');
  const upgradeFund = loadJson('upgrade-fund.json');
  if (upgradeFund) {
    db.prepare(`
      UPDATE upgrade_fund SET
        current_level = ?,
        current_amount = ?,
        target_amount = ?,
        updated_at = ?
      WHERE id = 1
    `).run(
      upgradeFund.currentLevel || 1,
      upgradeFund.currentAmount || 0,
      upgradeFund.targetAmount || 0,
      new Date().toISOString()
    );
    console.log(`  ✅ Migrated upgrade fund`);
  }

  // ==========================================================================
  // VERIFY MIGRATION
  // ==========================================================================
  console.log('\n📊 Migration verification:\n');

  const tables = [
    ['users', 'SELECT COUNT(*) as count FROM users'],
    ['fish', 'SELECT COUNT(*) as count FROM fish'],
    ['chat_messages', 'SELECT COUNT(*) as count FROM chat_messages'],
    ['events', 'SELECT COUNT(*) as count FROM events'],
    ['user_badges', 'SELECT COUNT(*) as count FROM user_badges'],
    ['user_event_claims', 'SELECT COUNT(*) as count FROM user_event_claims'],
    ['spent_txs', 'SELECT COUNT(*) as count FROM spent_txs']
  ];

  tables.forEach(([name, query]) => {
    const result = db.prepare(query).get();
    console.log(`  ${name}: ${result.count} rows`);
  });

  // Check tank state
  const tank = db.prepare('SELECT level, total_value, cleanliness FROM tank_state WHERE id = 1').get();
  console.log(`  tank_state: level=${tank.level}, value=${tank.total_value}, cleanliness=${Math.round(tank.cleanliness)}%`);

  console.log('\n✅ Migration complete!');
  console.log(`📁 Original JSON files backed up to: ${BACKUP_DIR}`);
  console.log('\n⚠️  Next steps:');
  console.log('   1. Review the data above');
  console.log('   2. Update server.js to use SQLite instead of JSON files');
  console.log('   3. Test all endpoints');
  console.log('   4. When confident, remove or archive the JSON files');
}

// Run if called directly
if (require.main === module) {
  try {
    migrate();
    process.exit(0);
  } catch (err) {
    console.error('\n❌ Migration failed:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
}

module.exports = { migrate };
