/**
 * db/database.js
 *
 * Opens the SQLite database and ensures the schema exists.
 *
 * better-sqlite3 is synchronous, so this module runs once at startup and
 * exports the live `db` instance for use by any route that needs it.
 *
 * Database file location: data/healthsphere.db
 * The data/ directory is excluded from git via .gitignore.
 */

"use strict";

const fs   = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

// ---------------------------------------------------------------------------
// Open (or create) the database file
// ---------------------------------------------------------------------------

const DB_PATH = path.join(__dirname, "..", "data", "healthsphere.db");

// Ensure the data directory exists before opening the database file.
// recursive: true makes this a no-op when the directory is already present,
// so it is safe to run on every startup without touching an existing database.
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);

// WAL mode gives better read/write concurrency and is safe on the local
// filesystem. It is the standard recommendation for better-sqlite3.
db.pragma("journal_mode = WAL");

// Foreign-key enforcement is off by default in SQLite.
// Enable it now so that any future relations are constrained correctly.
db.pragma("foreign_keys = ON");

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

/**
 * users
 *
 * Columns:
 *   id            – auto-incrementing integer primary key
 *   name          – display name, required
 *   email         – unique across all users, nullable
 *                   (a user may register with mobile only)
 *   mobile        – unique across all users, nullable
 *                   (a user may register with email only)
 *   password_hash – bcrypt hash produced at registration, never plaintext
 *   created_at    – ISO-8601 UTC timestamp set once on insert
 *
 * Application-level rule (enforced in the route, not here):
 *   At least one of email or mobile must be supplied at registration.
 *   SQLite's CHECK does not evaluate IS NOT NULL across two columns
 *   reliably in all versions, so this is handled in route validation
 *   instead.
 *
 * Constraints enforced by SQLite:
 *   - name, password_hash, created_at are NOT NULL
 *   - email is UNIQUE (NULL values are not considered duplicates in SQLite,
 *     so two users with no email do not conflict)
 *   - mobile is UNIQUE (same NULL behaviour as above)
 */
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

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

module.exports = db;
