"use strict";

/**
 * test/session-store.test.js
 *
 * Unit tests for BetterSQLite3Store in isolation.
 * Uses an in-memory database — data/healthsphere.db is never opened.
 */

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const BetterSQLite3Store = require("../db/session-store");
const { createTestDb } = require("../test-support/db-factory");

let store;
let db;

before(() => {
  db    = createTestDb();
  store = new BetterSQLite3Store(db);
});

after(() => {
  store.close();
  db.close();
});

// ---------------------------------------------------------------------------
// set → get round-trip
// ---------------------------------------------------------------------------

test("set() stores a session and get() retrieves it", (t, done) => {
  const sid     = "test-sid-1";
  const session = { cookie: { expires: new Date(Date.now() + 60_000) }, userId: 42 };

  store.set(sid, session, (setErr) => {
    assert.ifError(setErr);
    store.get(sid, (getErr, retrieved) => {
      assert.ifError(getErr);
      assert.ok(retrieved, "session should be found");
      assert.equal(retrieved.userId, 42);
      done();
    });
  });
});

// ---------------------------------------------------------------------------
// get() returns null for unknown sid
// ---------------------------------------------------------------------------

test("get() returns null for an unknown session id", (t, done) => {
  store.get("no-such-sid", (err, result) => {
    assert.ifError(err);
    assert.equal(result, null);
    done();
  });
});

// ---------------------------------------------------------------------------
// get() returns null for an expired session
// ---------------------------------------------------------------------------

test("get() returns null for an expired session", (t, done) => {
  const sid     = "expired-sid";
  const session = { cookie: { expires: new Date(Date.now() - 1_000) } }; // already past

  store.set(sid, session, (setErr) => {
    assert.ifError(setErr);
    store.get(sid, (getErr, result) => {
      assert.ifError(getErr);
      assert.equal(result, null, "expired session should not be returned");
      done();
    });
  });
});

// ---------------------------------------------------------------------------
// destroy() removes the session
// ---------------------------------------------------------------------------

test("destroy() removes the session", (t, done) => {
  const sid     = "destroy-sid";
  const session = { cookie: { expires: new Date(Date.now() + 60_000) } };

  store.set(sid, session, (setErr) => {
    assert.ifError(setErr);
    store.destroy(sid, (destroyErr) => {
      assert.ifError(destroyErr);
      store.get(sid, (getErr, result) => {
        assert.ifError(getErr);
        assert.equal(result, null, "session should be gone after destroy");
        done();
      });
    });
  });
});

// ---------------------------------------------------------------------------
// touch() extends expiry
// ---------------------------------------------------------------------------

test("touch() extends the session expiry", (t, done) => {
  const sid        = "touch-sid";
  const shortExpiry = new Date(Date.now() + 5_000);  // 5 s
  const longExpiry  = new Date(Date.now() + 120_000); // 2 min
  const session     = { cookie: { expires: shortExpiry } };

  store.set(sid, session, (setErr) => {
    assert.ifError(setErr);
    // Read the original expiry from the DB directly
    const before = db.prepare("SELECT expired FROM sessions WHERE sid = ?").get(sid);

    const updated = { cookie: { expires: longExpiry } };
    store.touch(sid, updated, (touchErr) => {
      assert.ifError(touchErr);
      const after = db.prepare("SELECT expired FROM sessions WHERE sid = ?").get(sid);
      assert.ok(after.expired > before.expired, "expiry should have increased");
      done();
    });
  });
});

// ---------------------------------------------------------------------------
// close() clears the cleanup timer without throwing
// ---------------------------------------------------------------------------

test("close() clears the cleanup timer without throwing", () => {
  // Create a fresh store so closing it does not affect the suite-level store.
  const db2    = createTestDb();
  const store2 = new BetterSQLite3Store(db2);
  assert.doesNotThrow(() => store2.close());
  db2.close();
});
