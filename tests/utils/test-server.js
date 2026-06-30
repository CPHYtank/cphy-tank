// Test Server Setup — Simple approach using real running server or direct DB
const http = require('http');
const Database = require('better-sqlite3');
const path = require('path');

const REAL_SERVER_URL = 'http://localhost:3000';

/**
 * Check if real server is running
 */
async function isRealServerRunning() {
  return new Promise((resolve) => {
    http.get(`${REAL_SERVER_URL}/api/tank`, (res) => {
      resolve(res.statusCode === 200);
    }).on('error', () => resolve(false));
  });
}

/**
 * Create a fresh in-memory database for direct DB tests
 */
function createTestDb() {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  
  // Run schema
  const fs = require('fs');
  const schemaPath = path.join(__dirname, '../../server/database/schema.sql');
  if (fs.existsSync(schemaPath)) {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schema);
  }
  
  return db;
}

/**
 * Get base URL for API tests (real server)
 */
function getBaseUrl() {
  return REAL_SERVER_URL;
}

module.exports = {
  isRealServerRunning,
  createTestDb,
  getBaseUrl,
  REAL_SERVER_URL
};
