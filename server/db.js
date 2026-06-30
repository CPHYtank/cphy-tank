// Database connection singleton for CPHY Tank
// Uses better-sqlite3 (synchronous, fast, embedded)

const path = require('path');
const Database = require('better-sqlite3');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'database.sqlite');

let db = null;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    // Enable WAL mode for better concurrency (only for file-based DB)
    if (DB_PATH !== ':memory:') {
      db.pragma('journal_mode = WAL');
    }
    // Enable foreign keys
    db.pragma('foreign_keys = ON');
  }
  return db;
}

function initSchema() {
  const database = getDb();
  const schemaPath = path.join(__dirname, 'database', 'schema.sql');
  const fs = require('fs');
  
  if (fs.existsSync(schemaPath)) {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    database.exec(schema);
    console.log('✅ Database schema initialized');
  } else {
    console.error('❌ Schema file not found:', schemaPath);
    throw new Error('Schema file missing');
  }
  
  // Migration: add message_type column if missing
  try {
    const columns = database.prepare("PRAGMA table_info(chat_messages)").all();
    const hasMessageType = columns.some(c => c.name === 'message_type');
    if (!hasMessageType) {
      database.prepare("ALTER TABLE chat_messages ADD COLUMN message_type TEXT").run();
      console.log('✅ Migration: added message_type column');
    }
  } catch (e) {
    console.log('Migration note:', e.message);
  }

  // Migration: add last_ghost_at column if missing
  try {
    const fishColumns = database.prepare("PRAGMA table_info(fish)").all();
    const hasLastGhost = fishColumns.some(c => c.name === 'last_ghost_at');
    if (!hasLastGhost) {
      database.prepare("ALTER TABLE fish ADD COLUMN last_ghost_at DATETIME").run();
      console.log('✅ Migration: added last_ghost_at column');
    }
  } catch (e) {
    console.log('Migration note:', e.message);
  }
}

function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}

// Helper: run within a transaction
function transaction(fn) {
  const database = getDb();
  return database.transaction(fn);
}

module.exports = {
  getDb,
  initSchema,
  closeDb,
  transaction
};
