"use strict";

/**
 * test/wellness.test.js
 *
 * Tests for POST /api/wellness-check and the parseField input hardening.
 * Uses an in-memory database — data/healthsphere.db is never opened.
 */

process.env.SESSION_SECRET = "test-session-secret-wellness";

const { test, before, after } = require("node:test");
const assert  = require("node:assert/strict");
const http    = require("node:http");
const { createApp }    = require("../server");
const { createTestDb } = require("../test-support/db-factory");

let server;
let baseUrl;
let db;

before(async () => {
  db = createTestDb();
  const app = createApp(db, process.env.SESSION_SECRET);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve()))
  );
  db.close();
});

async function wellness(payload) {
  const res = await fetch(`${baseUrl}/api/wellness-check`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify(payload),
  });
  return { status: res.status, body: await res.json() };
}

// ---------------------------------------------------------------------------
// Happy path
// ---------------------------------------------------------------------------

test("valid inputs return insights and disclaimer", async () => {
  const { status, body } = await wellness({
    age: 30, sleepHours: 7, activityMinutes: 150, waterGlasses: 8,
  });
  assert.equal(status, 200);
  assert.ok(Array.isArray(body.insights));
  assert.equal(body.insights.length, 3);
  assert.ok(typeof body.disclaimer === "string");
});

test("numeric strings are accepted", async () => {
  const { status } = await wellness({
    age: "25", sleepHours: "7.5", activityMinutes: "200", waterGlasses: "9",
  });
  assert.equal(status, 200);
});

// ---------------------------------------------------------------------------
// parseField — whitespace-only strings
// ---------------------------------------------------------------------------

test("whitespace-only age returns 400", async () => {
  const { status, body } = await wellness({
    age: "   ", sleepHours: 7, activityMinutes: 150, waterGlasses: 8,
  });
  assert.equal(status, 400);
  assert.match(body.error, /age is required/);
});

test("whitespace-only sleepHours returns 400", async () => {
  const { status, body } = await wellness({
    age: 30, sleepHours: "\t", activityMinutes: 150, waterGlasses: 8,
  });
  assert.equal(status, 400);
  assert.match(body.error, /sleepHours is required/);
});

// ---------------------------------------------------------------------------
// parseField — boolean inputs
// ---------------------------------------------------------------------------

test("boolean true for age returns 400", async () => {
  const { status, body } = await wellness({
    age: true, sleepHours: 7, activityMinutes: 150, waterGlasses: 8,
  });
  assert.equal(status, 400);
  assert.match(body.error, /age is required/);
});

test("boolean false for waterGlasses returns 400", async () => {
  const { status, body } = await wellness({
    age: 30, sleepHours: 7, activityMinutes: 150, waterGlasses: false,
  });
  assert.equal(status, 400);
  assert.match(body.error, /waterGlasses is required/);
});

// ---------------------------------------------------------------------------
// parseField — array and object inputs
// ---------------------------------------------------------------------------

test("array for age returns 400", async () => {
  const { status, body } = await wellness({
    age: [30], sleepHours: 7, activityMinutes: 150, waterGlasses: 8,
  });
  assert.equal(status, 400);
  assert.match(body.error, /age is required/);
});

test("object for sleepHours returns 400", async () => {
  const { status, body } = await wellness({
    age: 30, sleepHours: { v: 7 }, activityMinutes: 150, waterGlasses: 8,
  });
  assert.equal(status, 400);
  assert.match(body.error, /sleepHours is required/);
});

// ---------------------------------------------------------------------------
// Range validation
// ---------------------------------------------------------------------------

test("age below 13 returns 400", async () => {
  const { status, body } = await wellness({
    age: 12, sleepHours: 7, activityMinutes: 150, waterGlasses: 8,
  });
  assert.equal(status, 400);
  assert.match(body.error, /13 and 120/);
});

test("age above 120 returns 400", async () => {
  const { status, body } = await wellness({
    age: 121, sleepHours: 7, activityMinutes: 150, waterGlasses: 8,
  });
  assert.equal(status, 400);
  assert.match(body.error, /13 and 120/);
});

test("fractional age returns 400", async () => {
  const { status, body } = await wellness({
    age: 25.5, sleepHours: 7, activityMinutes: 150, waterGlasses: 8,
  });
  assert.equal(status, 400);
  assert.match(body.error, /whole number/);
});

test("sleepHours not a half-increment returns 400", async () => {
  const { status, body } = await wellness({
    age: 30, sleepHours: 7.3, activityMinutes: 150, waterGlasses: 8,
  });
  assert.equal(status, 400);
  assert.match(body.error, /half-hour/);
});

// ---------------------------------------------------------------------------
// Insight content
// ---------------------------------------------------------------------------

test("low sleep produces the low-sleep insight", async () => {
  const { body } = await wellness({
    age: 30, sleepHours: 5, activityMinutes: 150, waterGlasses: 8,
  });
  assert.ok(body.insights[0].includes("below seven hours"));
});

test("high activity produces the goal-reached insight", async () => {
  const { body } = await wellness({
    age: 30, sleepHours: 8, activityMinutes: 200, waterGlasses: 8,
  });
  assert.ok(body.insights[1].includes("150-minute weekly activity goal"));
});

test("low water produces the drink-more insight", async () => {
  const { body } = await wellness({
    age: 30, sleepHours: 8, activityMinutes: 150, waterGlasses: 3,
  });
  assert.ok(body.insights[2].includes("drinking water regularly"));
});

// ---------------------------------------------------------------------------
// Malformed JSON
// ---------------------------------------------------------------------------

test("malformed JSON returns 400", async () => {
  const res = await fetch(`${baseUrl}/api/wellness-check`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    "{bad",
  });
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.match(body.error, /valid JSON/);
});
