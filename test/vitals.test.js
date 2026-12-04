"use strict";

process.env.SESSION_SECRET = "test-session-secret-vitals";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { createApp } = require("../server");
const { createTestDb } = require("../test-support/db-factory");

let server;
let baseUrl;
let db;

before(async () => {
  db = createTestDb();
  server = http.createServer(createApp(db, process.env.SESSION_SECRET));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  );
  db.close();
});

async function analyze(payload) {
  const response = await fetch(`${baseUrl}/api/vitals-analysis`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recordedAt: new Date().toISOString(),
      ...payload,
    }),
  });
  return { status: response.status, body: await response.json() };
}

test("blood pressure validates readings and uses adult comparison context", async () => {
  const valid = await analyze({
    type: "bloodPressure",
    systolic: "128.5",
    diastolic: "78",
    age: "35",
  });
  assert.equal(valid.status, 200);
  assert.equal(valid.body.result.valueText, "128.5/78 mmHg");
  assert.match(valid.body.result.interpretation, /elevated comparison range/);
  assert.match(valid.body.result.rangeAssessment, /Above the AHA optimal adult category/);
  assert.equal(valid.body.result.rangeStatus, "outside");
  assert.match(valid.body.result.source.url, /^https:\/\/www\.heart\.org\//);

  const invalid = await analyze({
    type: "bloodPressure",
    systolic: 70,
    diastolic: 90,
  });
  assert.equal(invalid.status, 400);

  const urgent = await analyze({
    type: "bloodPressure",
    systolic: 181,
    diastolic: 100,
    age: 35,
  });
  assert.equal(urgent.status, 200);
  assert.match(urgent.body.result.guidance, /emergency services now/);
});

test("blood pressure does not apply adult categories without adult age context", async () => {
  const result = await analyze({
    type: "bloodPressure",
    systolic: 120,
    diastolic: 80,
    age: 17,
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.result.interpretation, "Interpretation unavailable.");
  assert.match(result.body.result.rangeAssessment, /not applied without adult age context/);
  assert.equal(result.body.result.rangeStatus, "unavailable");
});

test("blood glucose accepts both units and preserves separate contexts", async () => {
  const mg = await analyze({
    type: "bloodSugar",
    value: "126.5",
    unit: "mg/dL",
    context: "fasting",
  });
  const mmol = await analyze({
    type: "bloodSugar",
    value: "7.03",
    unit: "mmol/L",
    context: "afterMeal",
  });
  assert.equal(mg.status, 200);
  assert.equal(mmol.status, 200);
  assert.equal(mg.body.result.context, "fasting");
  assert.equal(mmol.body.result.context, "afterMeal");
  assert.equal(mmol.body.result.interpretation, "Use your personal target; no general classification is applied.");
  assert.match(mmol.body.result.rangeAssessment, /use your clinician-provided target/);
  assert.equal(mg.body.result.chartValue, 126.5);
  assert.equal(mmol.body.result.chartValue, 126.54);

  const invalid = await analyze({
    type: "bloodSugar",
    value: 100,
    unit: "mg/dL",
    context: "overnight",
  });
  assert.equal(invalid.status, 400);
});

test("heart rate only uses resting reference when age is available", async () => {
  const resting = await analyze({
    type: "heartRate",
    value: "72",
    context: "resting",
    age: 30,
  });
  const postActivity = await analyze({
    type: "heartRate",
    value: 120,
    context: "afterActivity",
    age: 30,
  });
  assert.equal(resting.status, 200);
  assert.match(resting.body.result.referenceRange, /60–100 BPM/);
  assert.match(resting.body.result.rangeAssessment, /Within the cited resting reference/);
  assert.equal(resting.body.result.rangeStatus, "within");
  assert.match(postActivity.body.result.guidance, /not applied after activity/);
  assert.match(postActivity.body.result.rangeAssessment, /not applied after activity/);
});

test("SpO2 uses source-backed general ranges with personal-target and symptom caveats", async () => {
  const expected = await analyze({ type: "spo2", value: "97.5" });
  const below = await analyze({ type: "spo2", value: 94 });
  const provider = await analyze({ type: "spo2", value: 92 });
  const urgent = await analyze({ type: "spo2", value: 88 });
  assert.equal(expected.status, 200);
  assert.equal(expected.body.result.interpretation, "Within the general reference range.");
  assert.match(expected.body.result.rangeAssessment, /95–100%/);
  assert.match(expected.body.result.whenToSeekCare, /symptoms are serious or worsening/);
  assert.match(expected.body.result.source.url, /^https:\/\/www\.fda\.gov\//);
  assert.equal(expected.body.result.additionalSources[0].url, "https://medlineplus.gov/lab-tests/pulse-oximetry/");
  assert.match(below.body.result.rangeAssessment, /Below the general 95–100% range/);
  assert.match(provider.body.result.whenToSeekCare, /92% or lower/);
  assert.match(urgent.body.result.whenToSeekCare, /immediate medical attention/);
  assert.equal(urgent.body.result.rangeStatus, "urgent");

  const invalid = await analyze({ type: "spo2", value: 101 });
  assert.equal(invalid.status, 400);
});

test("temperature converts units and restricts adult oral comparison", async () => {
  const celsius = await analyze({
    type: "temperature",
    value: "37.0",
    unit: "°C",
    site: "oral",
    context: "resting",
    age: 24,
  });
  const fahrenheit = await analyze({
    type: "temperature",
    value: "98.6",
    unit: "°F",
    site: "oral",
    context: "resting",
    age: 24,
  });
  const child = await analyze({
    type: "temperature",
    value: 37,
    unit: "°C",
    site: "oral",
    context: "resting",
    age: 10,
  });
  assert.equal(celsius.status, 200);
  assert.equal(fahrenheit.status, 200);
  assert.equal(celsius.body.result.interpretation, fahrenheit.body.result.interpretation);
  assert.equal(celsius.body.result.chartValue, fahrenheit.body.result.chartValue);
  assert.match(celsius.body.result.rangeAssessment, /Within the cited general adult resting reference/);
  assert.match(child.body.result.guidance, /adult oral-at-rest reference is not applied/);
  assert.match(child.body.result.rangeAssessment, /not applied/);

  const afterActivity = await analyze({
    type: "temperature",
    value: 37,
    unit: "°C",
    site: "oral",
    context: "afterActivity",
    age: 24,
  });
  assert.match(afterActivity.body.result.guidance, /adult oral-at-rest reference is not applied/);
});

test("respiratory rate requires context and only compares adults at rest", async () => {
  const valid = await analyze({
    type: "respiratoryRate",
    value: 16,
    context: "resting",
    age: 40,
  });
  assert.equal(valid.status, 200);
  assert.match(valid.body.result.referenceRange, /12–18 breaths per minute/);
  assert.match(valid.body.result.rangeAssessment, /Within the cited adult resting reference/);

  const invalid = await analyze({
    type: "respiratoryRate",
    value: 16.5,
    context: "resting",
    age: 40,
  });
  assert.equal(invalid.status, 400);
});

test("vitals endpoint rejects missing timestamp and future readings", async () => {
  const missing = await analyze({ type: "spo2", value: 98, recordedAt: "" });
  assert.equal(missing.status, 400);

  const future = await analyze({
    type: "spo2",
    value: 98,
    recordedAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
  assert.equal(future.status, 400);
});

test("vitals endpoint rejects missing, unsupported and malformed measurement fields", async () => {
  const noMeasurement = await analyze({ type: "heartRate", context: "resting" });
  const badUnit = await analyze({
    type: "temperature",
    value: 37,
    unit: "Kelvin",
    site: "oral",
    context: "resting",
  });
  const badType = await analyze({ type: "oxygen", value: 97 });
  const malformedAge = await analyze({ type: "heartRate", value: 70, context: "resting", age: 18.5 });

  assert.equal(noMeasurement.status, 400);
  assert.equal(badUnit.status, 400);
  assert.equal(badType.status, 400);
  assert.equal(malformedAge.status, 400);
});
