// Test cleanup helper — Deletes all data from all tables in correct order (children first)
function clearAllTables(db) {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r => r.name);
  
  const deleteOrder = [
    'user_event_claims',
    'dm_messages',
    'dm_conversations',
    'friends',
    'user_badges',
    'chat_messages',    // deleting from chat_messages triggers FTS cleanup
    'spent_txs',
    'transactions',
    'fish',
    'chat_tolls',
    'request_logs',
    'events',
    'tank_state',
    'upgrade_fund',
    'users'
  ];
  
  for (const table of deleteOrder) {
    if (tables.includes(table)) {
      try {
        db.prepare(`DELETE FROM ${table}`).run();
      } catch (err) {
        // Ignore errors
      }
    }
  }
}

module.exports = { clearAllTables };
