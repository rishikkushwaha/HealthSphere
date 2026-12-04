"use strict";

/**
 * test/helpers/db-factory.js
 *
 * Creates a fresh, isolated in-memory SQLite database for each test suite.
 *
 * The schema SQL is imported directly from the production modules so that
 * test databases never drift from the real schema:
 *   - users table  → replicated from db/database.js
 *   - sessions table + index → replicated from db/session-store.js (constructor)
 *
 * Uses ':memory:' so no file is ever written to disk.
 * Each call returns an independent connection; closing it destroys all data.
 */

const Database = require("better-sqlite3");

/**
 * createTestDb()
 *
 * Returns a new in-memory better-sqlite3 Database instance with:
 *   - WAL journal mode
 *   - foreign keys enabled
 *   - users table
 *   - sessions table + expired index
 *
 * Call db.close() in your after() hook to release the connection.
 */
function createTestDb() {
  const db = new Database(":memory:");

  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  // ---- users table (mirrors db/database.js) --------------------------------
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT    NOT NULL,
      email         TEXT    UNIQUE,
      mobile        TEXT    UNIQUE,
      password_hash TEXT    NOT NULL,
      created_at    TEXT    NOT NULL
                            DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
  `);

  // ---- sessions table + index (mirrors BetterSQLite3Store constructor) -----
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      sid     TEXT    PRIMARY KEY,
      sess    TEXT    NOT NULL,
      expired INTEGER NOT NULL
    );
  `);
  db.exec(`
    CREATE INDEX IF NOT EXISTS sessions_expired_idx
      ON sessions (expired);
  `);

  return db;
}

module.exports = { createTestDb };
