-- CPHY Tank — SQLite Schema
-- Created: 2026-06-17
-- Database: better-sqlite3

-- ============================================================================
-- USERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
  wallet TEXT PRIMARY KEY,
  username TEXT UNIQUE,
  joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  user_number INTEGER UNIQUE,
  tank_coins INTEGER DEFAULT 0,
  chat_credits INTEGER DEFAULT 0,
  last_active DATETIME,
  is_admin BOOLEAN DEFAULT FALSE,
  is_banned BOOLEAN DEFAULT FALSE,
  ban_reason TEXT,
  profile_json TEXT DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_active ON users(last_active);
CREATE INDEX IF NOT EXISTS idx_users_banned ON users(is_banned);

-- ============================================================================
-- FISH
-- ============================================================================
CREATE TABLE IF NOT EXISTS fish (
  id TEXT PRIMARY KEY,
  owner_wallet TEXT NOT NULL,
  name TEXT,
  custom_name TEXT,
  type TEXT NOT NULL,
  color TEXT,
  size INTEGER,
  speed REAL,
  hunger REAL DEFAULT 100,
  health REAL DEFAULT 100,
  state TEXT DEFAULT 'healthy',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_fed DATETIME,
  last_ghost_at DATETIME,
  value INTEGER DEFAULT 0,
  FOREIGN KEY (owner_wallet) REFERENCES users(wallet) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_fish_owner ON fish(owner_wallet);
CREATE INDEX IF NOT EXISTS idx_fish_state ON fish(state);

-- ============================================================================
-- CHAT MESSAGES (Public Tank Chat)
-- ============================================================================
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_wallet TEXT NOT NULL,
  sender_username TEXT,
  content TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  is_system BOOLEAN DEFAULT FALSE,
  is_pinned BOOLEAN DEFAULT FALSE,
  pin_tier TEXT, -- 'standard' or 'premium'
  pin_expires_at DATETIME,
  reply_to_id INTEGER,
  message_type TEXT, -- 'question', 'challenge', 'job', 'poll', 'trivia'
  reactions_json TEXT DEFAULT '{}',
  FOREIGN KEY (sender_wallet) REFERENCES users(wallet),
  FOREIGN KEY (reply_to_id) REFERENCES chat_messages(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_chat_time ON chat_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_pinned ON chat_messages(is_pinned, pin_expires_at) WHERE is_pinned = TRUE;

-- ============================================================================
-- DM CONVERSATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS dm_conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_a_wallet TEXT NOT NULL,
  user_b_wallet TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_message_at DATETIME,
  UNIQUE(user_a_wallet, user_b_wallet)
);

CREATE INDEX IF NOT EXISTS idx_dm_user_a ON dm_conversations(user_a_wallet);
CREATE INDEX IF NOT EXISTS idx_dm_user_b ON dm_conversations(user_b_wallet);

-- ============================================================================
-- DM MESSAGES
-- ============================================================================
CREATE TABLE IF NOT EXISTS dm_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL,
  sender_wallet TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  is_read BOOLEAN DEFAULT FALSE,
  FOREIGN KEY (conversation_id) REFERENCES dm_conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_wallet) REFERENCES users(wallet)
);

CREATE INDEX IF NOT EXISTS idx_dm_msg_conv ON dm_messages(conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dm_msg_unread ON dm_messages(conversation_id, is_read) WHERE is_read = FALSE;

-- ============================================================================
-- FRIENDS
-- ============================================================================
CREATE TABLE IF NOT EXISTS friends (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_wallet TEXT NOT NULL,
  recipient_wallet TEXT NOT NULL,
  status TEXT DEFAULT 'pending', -- pending, accepted, blocked
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  accepted_at DATETIME,
  UNIQUE(requester_wallet, recipient_wallet)
);

CREATE INDEX IF NOT EXISTS idx_friends_req ON friends(requester_wallet, status);
CREATE INDEX IF NOT EXISTS idx_friends_rec ON friends(recipient_wallet, status);

-- ============================================================================
-- TRANSACTIONS / SPENDING LOG
-- ============================================================================
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tx_hash TEXT UNIQUE,
  sender_wallet TEXT NOT NULL,
  recipient_wallet TEXT,
  amount REAL NOT NULL,
  type TEXT NOT NULL, -- buy, feed, rename, tip, chat_toll, pin, clean, upgrade
  status TEXT DEFAULT 'pending', -- pending, confirmed, failed
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  confirmed_at DATETIME,
  metadata_json TEXT DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_tx_sender ON transactions(sender_wallet, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_hash ON transactions(tx_hash);
CREATE INDEX IF NOT EXISTS idx_tx_type ON transactions(type);

-- ============================================================================
-- BADGES / COLLECTIBLES
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_badges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wallet TEXT NOT NULL,
  badge_id TEXT NOT NULL,
  awarded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(wallet, badge_id)
);

CREATE INDEX IF NOT EXISTS idx_badges_user ON user_badges(wallet);
CREATE INDEX IF NOT EXISTS idx_badges_id ON user_badges(badge_id);

-- ============================================================================
-- TANK STATE (Singleton)
-- ============================================================================
CREATE TABLE IF NOT EXISTS tank_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  level INTEGER DEFAULT 1,
  total_value INTEGER DEFAULT 0,
  cleanliness REAL DEFAULT 100,
  community_food_pool INTEGER DEFAULT 0,
  community_food_overflow INTEGER DEFAULT 0,
  last_fed DATETIME,
  last_cleanliness_update DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_state_update DATETIME DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Initialize singleton row
INSERT OR IGNORE INTO tank_state (id) VALUES (1);

-- ============================================================================
-- EVENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL, -- scheduled, random, challenge
  description TEXT,
  start_date DATETIME NOT NULL,
  end_date DATETIME NOT NULL,
  collectible_id TEXT,
  collectible_name TEXT,
  is_active BOOLEAN DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_events_time ON events(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_events_active ON events(is_active);

-- ============================================================================
-- USER EVENT CLAIMS
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_event_claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wallet TEXT NOT NULL,
  event_id TEXT NOT NULL,
  claimed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(wallet, event_id)
);

CREATE INDEX IF NOT EXISTS idx_event_claims_user ON user_event_claims(wallet);
CREATE INDEX IF NOT EXISTS idx_event_claims_event ON user_event_claims(event_id);

-- ============================================================================
-- CHAT TOLLS (Per-user pending toll tracking)
-- ============================================================================
CREATE TABLE IF NOT EXISTS chat_tolls (
  wallet TEXT PRIMARY KEY,
  messages_count INTEGER DEFAULT 0,
  toll_paid REAL DEFAULT 0,
  last_settled_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  pending_toll REAL DEFAULT 0,
  is_delinquent BOOLEAN DEFAULT FALSE,
  delinquent_since DATETIME
);

CREATE INDEX IF NOT EXISTS idx_tolls_delinquent ON chat_tolls(is_delinquent) WHERE is_delinquent = TRUE;

-- ============================================================================
-- SPENT TX HASHES (Prevent double-spend)
-- ============================================================================
CREATE TABLE IF NOT EXISTS spent_txs (
  tx_hash TEXT PRIMARY KEY,
  wallet TEXT NOT NULL,
  used_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  type TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_spent_tx_wallet ON spent_txs(wallet);
CREATE INDEX IF NOT EXISTS idx_spent_tx_time ON spent_txs(used_at);

-- ============================================================================
-- UPGRADE FUND
-- ============================================================================
CREATE TABLE IF NOT EXISTS upgrade_fund (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  current_level INTEGER DEFAULT 1,
  current_amount INTEGER DEFAULT 0,
  target_amount INTEGER DEFAULT 0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO upgrade_fund (id) VALUES (1);

-- ============================================================================
-- REQUEST LOGS
-- ============================================================================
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

-- ============================================================================
-- AGENT LOGS (AI Agent Actions)
-- ============================================================================
CREATE TABLE IF NOT EXISTS agent_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id TEXT DEFAULT 'unknown',
  action TEXT NOT NULL,
  params_json TEXT DEFAULT '{}',
  result_json TEXT DEFAULT '{}',
  success BOOLEAN DEFAULT TRUE,
  ip_address TEXT,
  timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_agent_logs_time ON agent_logs(timestamp);
CREATE INDEX IF NOT EXISTS idx_agent_logs_action ON agent_logs(action);
CREATE INDEX IF NOT EXISTS idx_agent_logs_agent ON agent_logs(agent_id);

-- ============================================================================
-- FULL-TEXT SEARCH (FTS5)
-- ============================================================================
CREATE VIRTUAL TABLE IF NOT EXISTS chat_search USING fts5(
  content,
  sender_wallet,
  message_id,
  content_rowid,
  tokenize='porter'
);

-- Trigger to keep FTS index in sync
CREATE TRIGGER IF NOT EXISTS chat_search_insert AFTER INSERT ON chat_messages
BEGIN
  INSERT INTO chat_search(content, sender_wallet, message_id, content_rowid)
  VALUES (NEW.content, NEW.sender_wallet, NEW.id, NEW.rowid);
END;

CREATE TRIGGER IF NOT EXISTS chat_search_delete AFTER DELETE ON chat_messages
BEGIN
  DELETE FROM chat_search WHERE rowid = OLD.rowid;
END;

-- ============================================================================
-- POLLS
-- ============================================================================
CREATE TABLE IF NOT EXISTS polls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id INTEGER NOT NULL,
  creator_wallet TEXT NOT NULL,
  question TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME,
  is_active BOOLEAN DEFAULT TRUE,
  FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE,
  FOREIGN KEY (creator_wallet) REFERENCES users(wallet)
);

CREATE INDEX IF NOT EXISTS idx_polls_message ON polls(message_id);
CREATE INDEX IF NOT EXISTS idx_polls_active ON polls(is_active, expires_at);

CREATE TABLE IF NOT EXISTS poll_options (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  poll_id INTEGER NOT NULL,
  option_text TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0,
  FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_poll_options_poll ON poll_options(poll_id, sort_order);

CREATE TABLE IF NOT EXISTS poll_votes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  poll_id INTEGER NOT NULL,
  option_id INTEGER NOT NULL,
  voter_wallet TEXT NOT NULL,
  voted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE CASCADE,
  FOREIGN KEY (option_id) REFERENCES poll_options(id) ON DELETE CASCADE,
  UNIQUE(poll_id, voter_wallet)
);

CREATE INDEX IF NOT EXISTS idx_poll_votes_poll ON poll_votes(poll_id);
CREATE INDEX IF NOT EXISTS idx_poll_votes_voter ON poll_votes(voter_wallet);

-- Backfill existing messages into FTS
INSERT OR IGNORE INTO chat_search(content, sender_wallet, message_id, content_rowid)
SELECT content, sender_wallet, id, rowid FROM chat_messages WHERE rowid NOT IN (SELECT content_rowid FROM chat_search);
