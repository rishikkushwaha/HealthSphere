"use strict";

/**
 * db/session-store.js
 *
 * A custom express-session Store backed by the existing better-sqlite3
 * database connection.  No second SQLite driver is introduced.
 *
 * Sessions are kept in a `sessions` table:
 *
 *   sid     – the session ID string, primary key
 *   sess    – the full session object serialised as JSON
 *   expired – Unix timestamp (ms) at which this session expires.
 *             Stored as an INTEGER so SQLite can compare it cheaply.
 *             An index on this column makes the cleanup sweep fast.
 *
 * express-session contract implemented here:
 *   get(sid, cb)             – load one live session
 *   set(sid, session, cb)    – create or replace a session
 *   destroy(sid, cb)         – delete one session
 *   touch(sid, session, cb)  – extend the expiry of a live session
 *
 * All four methods call their callback as cb(error, result) following
 * the Node.js convention.  better-sqlite3 is synchronous, so the work
 * happens inline; we still invoke the callback asynchronously via
 * setImmediate so callers can rely on consistent async behaviour.
 *
 * A periodic cleanup sweep deletes expired rows every CLEANUP_INTERVAL ms.
 * The timer is unref'd so it does not prevent the process from exiting.
 */

const { Store } = require("express-session");

// How often to sweep expired sessions from the database (15 minutes).
const CLEANUP_INTERVAL = 15 * 60 * 1000;

class BetterSQLite3Store extends Store {
  /**
   * @param {import('better-sqlite3').Database} db  – the open DB instance
   */
  constructor(db) {
    super();
    this.db = db;

    // ---------------------------------------------------------------------------
    // Schema – sessions table
    // ---------------------------------------------------------------------------

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        sid     TEXT    PRIMARY KEY,
        sess    TEXT    NOT NULL,
        expired INTEGER NOT NULL
      );
    `);

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS sessions_expired_idx
        ON sessions (expired);
    `);

    // ---------------------------------------------------------------------------
    // Prepared statements (compiled once, reused on every call)
    // ---------------------------------------------------------------------------

    this._getStmt = this.db.prepare(
      "SELECT sess FROM sessions WHERE sid = ? AND expired > ?"
    );

    this._setStmt = this.db.prepare(`
      INSERT INTO sessions (sid, sess, expired)
      VALUES (@sid, @sess, @expired)
      ON CONFLICT (sid) DO UPDATE SET
        sess    = excluded.sess,
        expired = excluded.expired
    `);

    this._destroyStmt = this.db.prepare(
      "DELETE FROM sessions WHERE sid = ?"
    );

    this._touchStmt = this.db.prepare(
      "UPDATE sessions SET expired = @expired WHERE sid = @sid AND expired > @now"
    );

    this._cleanupStmt = this.db.prepare(
      "DELETE FROM sessions WHERE expired <= ?"
    );

    // ---------------------------------------------------------------------------
    // Periodic cleanup
    // ---------------------------------------------------------------------------

    const timer = setInterval(() => this._cleanup(), CLEANUP_INTERVAL);
    timer.unref(); // do not keep the Node.js event loop alive for this alone
    this._cleanupTimer = timer;
  }

  // ---------------------------------------------------------------------------
  // Public Store methods
  // ---------------------------------------------------------------------------

  /**
   * get(sid, cb)
   *
   * Called by express-session on every incoming request to hydrate the session.
   * Returns the parsed session object, or null/undefined when not found or
   * expired.  Expired rows are excluded by the WHERE clause so stale sessions
   * are never handed back to the application.
   */
  get(sid, cb) {
    setImmediate(() => {
      try {
        const row = this._getStmt.get(sid, Date.now());
        if (!row) return cb(null, null);
        cb(null, JSON.parse(row.sess));
      } catch (err) {
        cb(err);
      }
    });
  }

  /**
   * set(sid, session, cb)
   *
   * Called by express-session when a session is created or modified.
   * Uses an upsert (INSERT … ON CONFLICT DO UPDATE) so the same statement
   * handles both create and update without a separate read.
   *
   * Expiry: express-session sets session.cookie.expires when maxAge is
   * configured.  We use that value when present; otherwise we default to
   * 24 hours from now.
   */
  set(sid, session, cb) {
    setImmediate(() => {
      try {
        const expires =
          session.cookie && session.cookie.expires
            ? new Date(session.cookie.expires).getTime()
            : Date.now() + 24 * 60 * 60 * 1000;

        this._setStmt.run({ sid, sess: JSON.stringify(session), expired: expires });
        cb(null);
      } catch (err) {
        cb(err);
      }
    });
  }

  /**
   * destroy(sid, cb)
   *
   * Called by express-session on logout or explicit session destruction.
   */
  destroy(sid, cb) {
    setImmediate(() => {
      try {
        this._destroyStmt.run(sid);
        cb(null);
      } catch (err) {
        cb(err);
      }
    });
  }

  /**
   * touch(sid, session, cb)
   *
   * Called by express-session on each request when rolling sessions are
   * enabled, or when the session was loaded but not modified.  Extends the
   * expiry without rewriting the full session payload.
   *
   * The WHERE clause (`expired > now`) ensures we never resurrect a session
   * that expired between the get() call and this touch().
   */
  touch(sid, session, cb) {
    setImmediate(() => {
      try {
        const expires =
          session.cookie && session.cookie.expires
            ? new Date(session.cookie.expires).getTime()
            : Date.now() + 24 * 60 * 60 * 1000;

        this._touchStmt.run({ sid, expired: expires, now: Date.now() });
        cb(null);
      } catch (err) {
        cb(err);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Internal helpers
  // ---------------------------------------------------------------------------

  /**
   * close()
   *
   * Clears the periodic cleanup timer.  Call this during graceful shutdown
   * (e.g. inside a SIGTERM handler) so the timer does not delay process exit
   * and no cleanup sweep runs against a closing database connection.
   */
  close() {
    clearInterval(this._cleanupTimer);
  }

  _cleanup() {
    try {
      this._cleanupStmt.run(Date.now());
    } catch (err) {
      // Swallow — a failed cleanup sweep is not fatal. The rows will be
      // ignored by get() because of the `expired > ?` clause.
      console.error("Session cleanup error:", err.message);
    }
  }
}

module.exports = BetterSQLite3Store;
