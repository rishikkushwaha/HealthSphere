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

async function healthAnalysis(payload) {
  const res = await fetch(`${baseUrl}/api/health-analysis`, {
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

test("sleep insights use the age-specific CDC recommendation", async () => {
  const { body } = await wellness({
    age: 16, sleepHours: 7.5, activityMinutes: 150, waterGlasses: 8,
  });
  assert.ok(body.insights[0].includes("recommended range for teens"));
});

test("activity insights do not claim a weekly total meets guidelines", async () => {
  const { body } = await wellness({
    age: 30, sleepHours: 8, activityMinutes: 200, waterGlasses: 8,
  });
  assert.ok(body.insights[1].includes("cannot determine whether adult guidelines were met"));
});

test("water intake is not classified using a fixed glass-count threshold", async () => {
  const { body } = await wellness({
    age: 30, sleepHours: 8, activityMinutes: 150, waterGlasses: 3,
  });
  assert.ok(body.insights[2].includes("not classified as low or high"));
});

test("health analysis returns BMI, age-aware guidance, and source links", async () => {
  const { status, body } = await healthAnalysis({
    age: 30,
    heightValue: 170,
    heightUnit: "cm",
    weightValue: 70,
    weightUnit: "kg",
    sleepHours: 7,
    activityMinutes: 150,
    waterGlasses: 8,
  });

  assert.equal(status, 200);
  assert.equal(body.results.length, 4);
  assert.equal(body.results[0].value, "24.2 kg/m²");
  assert.equal(body.results[0].interpretation, "Healthy weight");
  assert.match(body.results[0].source.url, /^https:\/\/www\.cdc\.gov\//);
  assert.match(body.disclaimer, /not saved/);
});

test("BMI calculations convert imperial units to the same metric result", async () => {
  const metric = await healthAnalysis({
    age: 30,
    heightValue: 170,
    heightUnit: "cm",
    weightValue: 70,
    weightUnit: "kg",
    sleepHours: 7,
    activityMinutes: 150,
    waterGlasses: 8,
  });
  const imperial = await healthAnalysis({
    age: 30,
    heightValue: 66.9291339,
    heightUnit: "in",
    weightValue: 154.323584,
    weightUnit: "lb",
    sleepHours: 7,
    activityMinutes: 150,
    waterGlasses: 8,
  });

  assert.equal(metric.body.results[0].value, imperial.body.results[0].value);
});

test("health analysis accepts decimal metric and imperial height and weight", async () => {
  const metric = await healthAnalysis({
    age: 30,
    heightValue: 172.5,
    heightUnit: "cm",
    weightValue: 68.4,
    weightUnit: "kg",
    sleepHours: 7.5,
    activityMinutes: 150,
    waterGlasses: 8,
  });
  const imperial = await healthAnalysis({
    age: 30,
    heightValue: 67.9134,
    heightUnit: "in",
    weightValue: 150.796,
    weightUnit: "lb",
    sleepHours: 7.5,
    activityMinutes: 150,
    waterGlasses: 8,
  });

  assert.equal(metric.status, 200);
  assert.equal(imperial.status, 200);
  assert.equal(metric.body.results[0].value, imperial.body.results[0].value);
});

test("teen BMI is calculated without applying adult categories", async () => {
  const { status, body } = await healthAnalysis({
    age: 16,
    heightValue: 165,
    heightUnit: "cm",
    weightValue: 55,
    weightUnit: "kg",
    sleepHours: 8,
    activityMinutes: 300,
    waterGlasses: 7,
  });

  assert.equal(status, 200);
  assert.equal(body.results[0].interpretation, "Adult BMI category not applied.");
  assert.match(body.results[0].explanation, /sex-specific BMI-for-age percentiles/);
  assert.match(body.results[1].referenceRange, /8–10 hours/);
  assert.match(body.results[2].interpretation, /weekly total alone cannot show/);
});

test("adult BMI categories start at age 20 and sleep ranges vary for older adults", async () => {
  const age20 = await healthAnalysis({
    age: 20,
    heightValue: 100,
    heightUnit: "cm",
    weightValue: 25,
    weightUnit: "kg",
    sleepHours: 7,
    activityMinutes: 150,
    waterGlasses: 8,
  });
  const age61 = await healthAnalysis({
    age: 61,
    heightValue: 170,
    heightUnit: "cm",
    weightValue: 70,
    weightUnit: "kg",
    sleepHours: 8.5,
    activityMinutes: 150,
    waterGlasses: 8,
  });
  const age65 = await healthAnalysis({
    age: 65,
    heightValue: 170,
    heightUnit: "cm",
    weightValue: 70,
    weightUnit: "kg",
    sleepHours: 8.5,
    activityMinutes: 150,
    waterGlasses: 8,
  });

  assert.equal(age20.body.results[0].interpretation, "Overweight");
  assert.match(age61.body.results[1].interpretation, /Within the CDC recommended range/);
  assert.match(age65.body.results[1].interpretation, /Outside the CDC recommended range/);
});

test("health analysis rejects unsupported units", async () => {
  const { status, body } = await healthAnalysis({
    age: 30,
    heightValue: 170,
    heightUnit: "feet",
    weightValue: 70,
    weightUnit: "kg",
    sleepHours: 7,
    activityMinutes: 150,
    waterGlasses: 8,
  });

  assert.equal(status, 400);
  assert.match(body.error, /heightUnit must be cm or in/);
});

test("standalone BMI tool returns the same adult category", async () => {
  const response = await fetch(`${baseUrl}/api/tools/bmi`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      age: 30,
      heightValue: 170,
      heightUnit: "cm",
      weightValue: 70,
      weightUnit: "kg",
    }),
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.result.value, "24.2 kg/m²");
  assert.equal(body.result.interpretation, "Healthy weight");
});

test("standalone BMI accepts decimal metric and imperial height and weight", async () => {
  const submitBmi = async (payload) => {
    const response = await fetch(`${baseUrl}/api/tools/bmi`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return { status: response.status, body: await response.json() };
  };
  const metric = await submitBmi({
    age: 30,
    heightValue: 172.5,
    heightUnit: "cm",
    weightValue: 68.4,
    weightUnit: "kg",
  });
  const imperial = await submitBmi({
    age: 30,
    heightValue: 67.9134,
    heightUnit: "in",
    weightValue: 150.796,
    weightUnit: "lb",
  });

  assert.equal(metric.status, 200);
  assert.equal(imperial.status, 200);
  assert.equal(metric.body.result.value, imperial.body.result.value);
});

test("hydration tool provides a bounded general estimate", async () => {
  const response = await fetch(`${baseUrl}/api/tools/hydration`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ weightValue: 70, weightUnit: "kg" }),
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.estimatedLitres, 2.45);
  assert.match(body.limitations || body.limitation, /excessive|clinician/i);
});

test("sleep schedule tool calculates bedtime", async () => {
  const response = await fetch(`${baseUrl}/api/tools/sleep-schedule`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wakeTime: "07:00", targetDuration: 8 }),
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.bedtime, "23:00");
  assert.equal(body.wakeTime, "07:00");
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
