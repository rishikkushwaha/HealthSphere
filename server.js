const express = require("express");
const path = require("path");

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ---------------------------------------------------------------------------
// Helper functions
// ---------------------------------------------------------------------------

/**
 * parseField
 *
 * Converts a raw value from request.body into a number.
 *
 * The old toNumber() helper had a silent bug: toNumber(undefined) returned 0,
 * so a missing field would pass range checks as if the user had entered zero.
 *
 * parseField() fixes that by returning NaN for any value that is:
 *   - absent from the body (undefined)
 *   - explicitly null
 *   - an empty string ""
 *
 * NaN will then fail every isBetween() check, which produces a clear 400
 * error instead of silently accepting zero.
 */
function parseField(value) {
  if (value === undefined || value === null || value === "") {
    return NaN;
  }
  return typeof value === "number" ? value : Number(value);
}

/**
 * isBetween
 *
 * Returns true only when value is a real, finite number inside [minimum, maximum].
 * Number.isFinite rejects NaN, Infinity, and -Infinity.
 */
function isBetween(value, minimum, maximum) {
  return Number.isFinite(value) && value >= minimum && value <= maximum;
}

/**
 * isWholeNumber
 *
 * Returns true when value is a finite number with no fractional part.
 * Example: 7 → true, 7.5 → false, 7.1 → false.
 */
function isWholeNumber(value) {
  return Number.isFinite(value) && value % 1 === 0;
}

/**
 * isHalfIncrement
 *
 * Returns true when value is a finite number whose fractional part is
 * either .0 or .5, allowing entries like 6, 6.5, 7, 7.5.
 * Any other decimal (6.1, 6.25, 7.9) is rejected.
 */
function isHalfIncrement(value) {
  return Number.isFinite(value) && (value * 2) % 1 === 0;
}

// ---------------------------------------------------------------------------
// POST /api/wellness-check
// ---------------------------------------------------------------------------

app.post("/api/wellness-check", (request, response) => {

  // --- Guard: body must exist and be a plain object -------------------------
  //
  // express.json() sets request.body to undefined if the request has no body,
  // or if the Content-Type header is not application/json.
  // Accessing .age on undefined would throw a TypeError and crash the request,
  // so we stop early with a clear message instead.

  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    return response.status(400).json({
      error: "Request body is missing or not valid JSON. Send a JSON object with age, sleepHours, activityMinutes and waterGlasses.",
    });
  }

  // --- Parse all four fields -------------------------------------------------
  //
  // parseField() returns NaN for missing, null or empty values.
  // All subsequent checks rely on that NaN to catch absent fields.

  const age             = parseField(request.body.age);
  const sleepHours      = parseField(request.body.sleepHours);
  const activityMinutes = parseField(request.body.activityMinutes);
  const waterGlasses    = parseField(request.body.waterGlasses);

  // --- Per-field validation --------------------------------------------------
  //
  // Each field is checked separately so the error message names the exact
  // field that failed, rather than returning a single vague message.
  //
  // Validation order:
  //   1. Is the value present (not NaN)?           → "is required"
  //   2. Does it meet the type rule?               → whole number / half-step
  //   3. Is it within the allowed range?           → realistic bounds

  // age: required, whole number, 13–120
  if (!Number.isFinite(age)) {
    return response.status(400).json({ error: "age is required." });
  }
  if (!isWholeNumber(age)) {
    return response.status(400).json({ error: "age must be a whole number, for example 20." });
  }
  if (!isBetween(age, 13, 120)) {
    return response.status(400).json({ error: "age must be between 13 and 120." });
  }

  // sleepHours: required, half-hour increments (0, 0.5, 1 … 24), 0–24
  if (!Number.isFinite(sleepHours)) {
    return response.status(400).json({ error: "sleepHours is required." });
  }
  if (!isHalfIncrement(sleepHours)) {
    return response.status(400).json({ error: "sleepHours must be a whole or half-hour number, for example 6, 6.5 or 7." });
  }
  if (!isBetween(sleepHours, 0, 24)) {
    return response.status(400).json({ error: "sleepHours must be between 0 and 24." });
  }

  // activityMinutes: required, whole number, 0–10080 (7 days × 24 hrs × 60 mins)
  if (!Number.isFinite(activityMinutes)) {
    return response.status(400).json({ error: "activityMinutes is required." });
  }
  if (!isWholeNumber(activityMinutes)) {
    return response.status(400).json({ error: "activityMinutes must be a whole number, for example 150." });
  }
  if (!isBetween(activityMinutes, 0, 10080)) {
    return response.status(400).json({ error: "activityMinutes must be between 0 and 10080." });
  }

  // waterGlasses: required, whole number, 0–30
  if (!Number.isFinite(waterGlasses)) {
    return response.status(400).json({ error: "waterGlasses is required." });
  }
  if (!isWholeNumber(waterGlasses)) {
    return response.status(400).json({ error: "waterGlasses must be a whole number, for example 8." });
  }
  if (!isBetween(waterGlasses, 0, 30)) {
    return response.status(400).json({ error: "waterGlasses must be between 0 and 30." });
  }

  // --- Wellness analysis (unchanged from original) --------------------------

  const insights = [];

  if (sleepHours < 7) {
    insights.push("Your sleep entry is below seven hours. Try a regular bedtime routine and discuss persistent sleep concerns with a qualified professional.");
  } else {
    insights.push("Your sleep entry is within a commonly recommended range for many adults. Consistency matters too.");
  }

  if (activityMinutes < 150) {
    insights.push("Your weekly activity is below the common 150-minute goal for moderate activity. Build up gradually in ways that feel safe for you.");
  } else {
    insights.push("You reached the common 150-minute weekly activity goal. Include rest and choose activity that suits your health needs.");
  }

  if (waterGlasses < 6) {
    insights.push("Consider drinking water regularly through the day. Individual fluid needs vary, especially for people with medical conditions.");
  } else {
    insights.push("You recorded regular water intake. Keep in mind that individual hydration needs can vary.");
  }

  return response.json({
    insights,
    disclaimer: "HealthSphere provides general wellness education only. It does not diagnose conditions or replace medical advice.",
  });
});

// ---------------------------------------------------------------------------
// Error-handling middleware
// ---------------------------------------------------------------------------

/**
 * This four-argument function is Express's special error handler.
 * Express calls it automatically whenever:
 *   - body-parser rejects a malformed JSON body (e.g. a bare string like "hello")
 *   - any other middleware or route calls next(err)
 *
 * Without this, Express 5 returns an HTML stack-trace page, which is
 * confusing for clients that expect JSON and leaks internal details.
 *
 * The handler checks whether the error came from body-parser (status 400
 * and type "entity.parse.failed") and returns a clear JSON message.
 * Any other unexpected error gets a generic 500 response so internal
 * details are never exposed.
 */
// eslint-disable-next-line no-unused-vars
app.use((err, request, response, next) => {
  if (err.status === 400 && err.type === "entity.parse.failed") {
    return response.status(400).json({
      error: "Request body is missing or not valid JSON. Send a JSON object with age, sleepHours, activityMinutes and waterGlasses.",
    });
  }
  console.error(err);
  return response.status(500).json({ error: "An unexpected error occurred." });
});

app.listen(port, () => {
  console.log(`HealthSphere is running at http://localhost:${port}`);
});
