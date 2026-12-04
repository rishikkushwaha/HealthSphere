"use strict";

const express        = require("express");
const path           = require("path");
const bcrypt         = require("bcrypt");
const session        = require("express-session");
const BetterSQLite3Store = require("./db/session-store");

// ---------------------------------------------------------------------------
// App factory
// ---------------------------------------------------------------------------
//
// createApp(db, sessionSecret, options) builds and returns the configured
// Express application without binding to any port.  Keeping construction and
// listening separate lets tests import the app, inject an in-memory database,
// and bind to an OS-assigned port without touching data/healthsphere.db.
//
// options:
//   bcryptRounds {number} – override the bcrypt cost factor.
//                           Tests set this to 1 for speed; production always
//                           uses BCRYPT_ROUNDS (12).  Never pass a low value
//                           outside of the test environment.

function createApp(db, sessionSecret, options = {}) {

const app = express();

// ---------------------------------------------------------------------------
// Auth helpers
// ---------------------------------------------------------------------------

/**
 * Validation constants shared by register and login.
 *
 * EMAIL_RE  – RFC-5322-lite: local-part @ domain.tld. Applied to the
 *             lowercased identifier so casing doesn't affect detection.
 * MOBILE_RE – E.164-compatible: optional + then 7–15 digits.
 * BCRYPT_ROUNDS – cost factor 12 (~300 ms per hash on commodity hardware).
 */
const EMAIL_RE      = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_RE     = /^\+?[0-9]{7,15}$/;
const BCRYPT_ROUNDS = typeof options.bcryptRounds === "number" ? options.bcryptRounds : 12;
// bcrypt silently ignores bytes beyond position 72 (Blowfish key-schedule limit).
// Passwords are compared against their UTF-8 byte representation, so this limit
// must be checked in bytes, not characters.  Buffer.byteLength handles multi-byte
// characters correctly (e.g. a single '€' is 3 bytes).
const BCRYPT_MAX_BYTES = 72;


// ---------------------------------------------------------------------------
// Session middleware
// ---------------------------------------------------------------------------

app.use(
  session({
    store:             new BetterSQLite3Store(db),
    secret:            sessionSecret,
    resave:            false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      // secure: true in production sends the cookie only over HTTPS.
      // localhost does not use HTTPS, so secure must be false there.
      secure:   process.env.NODE_ENV === "production",
      sameSite: "lax",
      // 24-hour session lifetime.
      maxAge:   24 * 60 * 60 * 1000,
    },
  })
);

// ---------------------------------------------------------------------------
// Core middleware
// ---------------------------------------------------------------------------

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ---------------------------------------------------------------------------
// Helper functions – wellness-check
// ---------------------------------------------------------------------------

/**
 * parseField
 *
 * Converts a raw value from request.body into a number.
 *
 * Returns NaN (which fails every isBetween() check) for:
 *   - absent values: undefined, null
 *   - empty string: ""
 *   - whitespace-only strings: "  ", "\t", etc. — Number("  ") is 0, which
 *     would silently pass range checks as if the user had entered zero
 *   - non-numeric types that JavaScript coerces surprisingly:
 *       true  → 1, false → 0, [7] → 7
 *     Booleans, arrays, and objects are never valid wellness field values,
 *     so reject them explicitly rather than relying on accident.
 *
 * Accepts:
 *   - actual numbers:          7, 7.5
 *   - numeric strings:         "7", "7.5"
 *   - padded numeric strings:  "  7  " (Number() strips surrounding space)
 */
function parseField(value) {
  // Reject absent values and empty string.
  if (value === undefined || value === null || value === "") {
    return NaN;
  }
  // Reject booleans — true coerces to 1, false to 0, both misleading.
  if (typeof value === "boolean") {
    return NaN;
  }
  // Reject arrays and objects — [7] coerces to 7, {} to NaN by accident.
  // We want an explicit rejection, not a type-coercion lottery.
  if (typeof value === "object") {
    return NaN;
  }
  // Reject whitespace-only strings — Number("   ") is 0, not NaN.
  if (typeof value === "string" && value.trim() === "") {
    return NaN;
  }
  return typeof value === "number" ? value : Number(value);
}

/**
 * isBetween – true only when value is a finite number inside [min, max].
 */
function isBetween(value, minimum, maximum) {
  return Number.isFinite(value) && value >= minimum && value <= maximum;
}

/**
 * isWholeNumber – true when value is finite with no fractional part.
 */
function isWholeNumber(value) {
  return Number.isFinite(value) && value % 1 === 0;
}

/**
 * isHalfIncrement – true when fractional part is .0 or .5 (e.g. 6, 6.5, 7).
 */
function isHalfIncrement(value) {
  return Number.isFinite(value) && (value * 2) % 1 === 0;
}

/**
 * requireAuth
 *
 * Middleware that guards routes requiring a valid session.
 * Routes applied to this middleware return 401 when no session exists.
 * POST /api/wellness-check deliberately does NOT use this middleware,
 * keeping it accessible to guests.
 */
function requireAuth(request, response, next) {
  if (request.session && request.session.userId) {
    return next();
  }
  return response.status(401).json({ error: "Authentication required." });
}

// ---------------------------------------------------------------------------
// POST /api/auth/register
// ---------------------------------------------------------------------------

app.post("/api/auth/register", async (request, response) => {

  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    return response.status(400).json({ error: "Request body must be a JSON object." });
  }

  // Extract and normalise fields.
  // fullName  – display name, trimmed but not lowercased.
  // identifier – email or mobile; email normalised to lowercase.
  // confirmPassword – validated then discarded, never stored.
  // role – only "patient" accepted in this phase.

  const fullName        = typeof request.body.fullName        === "string" ? request.body.fullName.trim()        : null;
  const rawIdentifier   = typeof request.body.identifier      === "string" ? request.body.identifier.trim()      : null;
  const password        = typeof request.body.password        === "string" ? request.body.password               : null;
  const confirmPassword = typeof request.body.confirmPassword === "string" ? request.body.confirmPassword        : null;
  const role            = typeof request.body.role            === "string" ? request.body.role.trim()            : null;

  if (!fullName) {
    return response.status(400).json({ error: "fullName is required." });
  }

  if (!rawIdentifier) {
    return response.status(400).json({ error: "identifier is required." });
  }

  const isEmail  = EMAIL_RE.test(rawIdentifier.toLowerCase());
  const isMobile = !isEmail && MOBILE_RE.test(rawIdentifier);

  if (!isEmail && !isMobile) {
    return response.status(400).json({
      error: "identifier must be a valid email address or a phone number (7–15 digits, optional leading +).",
    });
  }

  const email  = isEmail  ? rawIdentifier.toLowerCase() : null;
  const mobile = isMobile ? rawIdentifier               : null;

  if (role !== "patient") {
    return response.status(400).json({ error: 'role must be "patient".' });
  }

  if (!password) {
    return response.status(400).json({ error: "password is required." });
  }
  if (password.length < 8) {
    return response.status(400).json({ error: "password must be at least 8 characters." });
  }
  if (Buffer.byteLength(password, "utf8") > BCRYPT_MAX_BYTES) {
    return response.status(400).json({ error: "password must not exceed 72 bytes." });
  }

  if (!confirmPassword) {
    return response.status(400).json({ error: "confirmPassword is required." });
  }
  if (password !== confirmPassword) {
    return response.status(400).json({ error: "password and confirmPassword do not match." });
  }

  // Duplicate checks before hashing to avoid bcrypt work on requests that fail.
  if (isEmail) {
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existing) {
      return response.status(409).json({ error: "An account with that email already exists." });
    }
  }
  if (isMobile) {
    const existing = db.prepare("SELECT id FROM users WHERE mobile = ?").get(mobile);
    if (existing) {
      return response.status(409).json({ error: "An account with that mobile number already exists." });
    }
  }

  try {
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const insert = db.prepare(`
      INSERT INTO users (name, email, mobile, password_hash)
      VALUES (@fullName, @email, @mobile, @passwordHash)
    `);

    const result = insert.run({ fullName, email, mobile, passwordHash });

    return response.status(201).json({
      message: "Account created successfully.",
      user: {
        id:     result.lastInsertRowid,
        name:   fullName,
        email,
        mobile,
      },
    });

  } catch (err) {
    // Race-condition uniqueness violation.
    if (err.code === "SQLITE_CONSTRAINT_UNIQUE" ||
       (err.code === "SQLITE_CONSTRAINT" && err.message.includes("UNIQUE"))) {
      const field = isEmail ? "email" : "mobile number";
      return response.status(409).json({ error: `An account with that ${field} already exists.` });
    }
    console.error("Registration error:", err);
    return response.status(500).json({ error: "An unexpected error occurred during registration." });
  }
});

// ---------------------------------------------------------------------------
// POST /api/auth/login
// ---------------------------------------------------------------------------

app.post("/api/auth/login", async (request, response) => {

  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    return response.status(400).json({ error: "Request body must be a JSON object." });
  }

  const rawIdentifier = typeof request.body.identifier === "string" ? request.body.identifier.trim() : null;
  const password      = typeof request.body.password   === "string" ? request.body.password          : null;

  if (!rawIdentifier) {
    return response.status(400).json({ error: "identifier is required." });
  }
  if (!password) {
    return response.status(400).json({ error: "password is required." });
  }

  // Detect identifier type using the same logic as registration.
  const isEmail  = EMAIL_RE.test(rawIdentifier.toLowerCase());
  const isMobile = !isEmail && MOBILE_RE.test(rawIdentifier);

  if (!isEmail && !isMobile) {
    // Intentionally vague: do not confirm whether the identifier format is
    // wrong or simply unregistered.
    return response.status(401).json({ error: "Invalid credentials." });
  }

  // Look up by the appropriate column.
  const identifier = isEmail ? rawIdentifier.toLowerCase() : rawIdentifier;
  const column     = isEmail ? "email" : "mobile";

  let user;
  try {
    user = db.prepare(
      `SELECT id, name, email, mobile, password_hash FROM users WHERE ${column} = ?`
    ).get(identifier);
  } catch (err) {
    console.error("Login DB error:", err);
    return response.status(500).json({ error: "An unexpected error occurred." });
  }

  // Constant-time guard: when no user is found we still run bcrypt.compare
  // against a dummy hash so the response time does not leak whether the
  // identifier is registered.
  // The hash below is a real bcrypt output (cost 12, 60 chars) that will never
  // match any real password; it exists solely to keep compare() busy for the
  // same ~300 ms as a genuine verification.
  const DUMMY_HASH = "$2b$12$rHIy11s8m4fgntW2yGsbjOIH9xrAWpb1RCdtodBT9t5JE0YpLbc5u";
  const hashToCompare = user ? user.password_hash : DUMMY_HASH;

  let passwordMatch;
  try {
    passwordMatch = await bcrypt.compare(password, hashToCompare);
  } catch (err) {
    console.error("bcrypt error:", err);
    return response.status(500).json({ error: "An unexpected error occurred." });
  }

  if (!user || !passwordMatch) {
    return response.status(401).json({ error: "Invalid credentials." });
  }

  // Session fixation protection: regenerate the session before writing to it.
  // This creates a new session ID and discards the old unauthenticated session.
  request.session.regenerate((err) => {
    if (err) {
      console.error("Session regeneration error:", err);
      return response.status(500).json({ error: "An unexpected error occurred." });
    }

    // Store only the user ID in the session. All other user data is fetched
    // from the database when needed (e.g. in GET /api/auth/me).
    request.session.userId = user.id;

    request.session.save((saveErr) => {
      if (saveErr) {
        console.error("Session save error:", saveErr);
        return response.status(500).json({ error: "An unexpected error occurred." });
      }

      return response.status(200).json({
        message: "Signed in successfully.",
        user: {
          id:     user.id,
          name:   user.name,
          email:  user.email,
          mobile: user.mobile,
        },
      });
    });
  });
});

// ---------------------------------------------------------------------------
// POST /api/auth/logout
// ---------------------------------------------------------------------------

app.post("/api/auth/logout", (request, response) => {

  if (!request.session || !request.session.userId) {
    // Already logged out — treat as success (idempotent).
    return response.status(200).json({ message: "Signed out." });
  }

  request.session.destroy((err) => {
    if (err) {
      console.error("Session destroy error:", err);
      return response.status(500).json({ error: "An unexpected error occurred during sign-out." });
    }
    // Clear the cookie from the browser even if the client doesn't send one.
    response.clearCookie("connect.sid");
    return response.status(200).json({ message: "Signed out." });
  });
});

// ---------------------------------------------------------------------------
// GET /api/auth/me
// ---------------------------------------------------------------------------

app.get("/api/auth/me", requireAuth, (request, response) => {

  let user;
  try {
    user = db.prepare(
      "SELECT id, name, email, mobile, created_at FROM users WHERE id = ?"
    ).get(request.session.userId);
  } catch (err) {
    console.error("GET /api/auth/me DB error:", err);
    return response.status(500).json({ error: "An unexpected error occurred." });
  }

  if (!user) {
    // User record was deleted after the session was created.
    request.session.destroy(() => {});
    return response.status(401).json({ error: "Authentication required." });
  }

  return response.status(200).json({ user });
});

// ---------------------------------------------------------------------------
// POST /api/wellness-check  (public – no requireAuth)
// ---------------------------------------------------------------------------

app.post("/api/wellness-check", (request, response) => {

  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    return response.status(400).json({
      error: "Request body must be valid JSON.",
    });
  }

  const age             = parseField(request.body.age);
  const sleepHours      = parseField(request.body.sleepHours);
  const activityMinutes = parseField(request.body.activityMinutes);
  const waterGlasses    = parseField(request.body.waterGlasses);

  if (!Number.isFinite(age)) {
    return response.status(400).json({ error: "age is required." });
  }
  if (!isWholeNumber(age)) {
    return response.status(400).json({ error: "age must be a whole number, for example 20." });
  }
  if (!isBetween(age, 13, 120)) {
    return response.status(400).json({ error: "age must be between 13 and 120." });
  }

  if (!Number.isFinite(sleepHours)) {
    return response.status(400).json({ error: "sleepHours is required." });
  }
  if (!isHalfIncrement(sleepHours)) {
    return response.status(400).json({ error: "sleepHours must be a whole or half-hour number, for example 6, 6.5 or 7." });
  }
  if (!isBetween(sleepHours, 0, 24)) {
    return response.status(400).json({ error: "sleepHours must be between 0 and 24." });
  }

  if (!Number.isFinite(activityMinutes)) {
    return response.status(400).json({ error: "activityMinutes is required." });
  }
  if (!isWholeNumber(activityMinutes)) {
    return response.status(400).json({ error: "activityMinutes must be a whole number, for example 150." });
  }
  if (!isBetween(activityMinutes, 0, 10080)) {
    return response.status(400).json({ error: "activityMinutes must be between 0 and 10080." });
  }

  if (!Number.isFinite(waterGlasses)) {
    return response.status(400).json({ error: "waterGlasses is required." });
  }
  if (!isWholeNumber(waterGlasses)) {
    return response.status(400).json({ error: "waterGlasses must be a whole number, for example 8." });
  }
  if (!isBetween(waterGlasses, 0, 30)) {
    return response.status(400).json({ error: "waterGlasses must be between 0 and 30." });
  }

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
 * Four-argument Express error handler.  Catches:
 *   - Malformed JSON bodies (entity.parse.failed from express.json())
 *   - Any error passed to next(err) by a route or middleware
 *
 * Returns generic JSON so internal details are never exposed to clients.
 */
// eslint-disable-next-line no-unused-vars
app.use((err, request, response, next) => {
  if (err.status === 400 && err.type === "entity.parse.failed") {
    return response.status(400).json({ error: "Request body must be valid JSON." });
  }
  console.error(err);
  return response.status(500).json({ error: "An unexpected error occurred." });
});

  return app;

} // end createApp

// ---------------------------------------------------------------------------
// Module export — used by tests
// ---------------------------------------------------------------------------

module.exports = { createApp };

// ---------------------------------------------------------------------------
// Entrypoint — only runs when invoked directly (npm start / node server.js)
// ---------------------------------------------------------------------------
//
// Guards the startup side-effects (dotenv, SESSION_SECRET check, listen) so
// that require('./server') in tests does not start a server or open a file DB.

if (require.main === module) {
  // Load environment variables from .env before anything reads process.env.
  // In production, variables are injected by the platform; dotenv is a no-op.
  require("dotenv").config();

  const dbModule = require("./db/database");

  // SESSION_SECRET must be set in the environment (.env in development,
  // a secrets manager or platform env var in production).
  // The server refuses to start without it so the mistake is caught early
  // rather than silently falling back to an insecure default.
  const SESSION_SECRET = process.env.SESSION_SECRET;
  if (!SESSION_SECRET) {
    console.error(
      "ERROR: SESSION_SECRET environment variable is not set.\n" +
      "Copy .env.example to .env, fill in SESSION_SECRET, then restart."
    );
    process.exit(1);
  }

  const port = process.env.PORT || 3000;
  const app  = createApp(dbModule, SESSION_SECRET);

  app.listen(port, () => {
    console.log(`HealthSphere is running at http://localhost:${port}`);
  });
}
