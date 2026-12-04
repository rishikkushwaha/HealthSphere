"use strict";

/**
 * test/auth.test.js
 *
 * Integration tests for all authentication endpoints.
 * Starts the Express app bound to an OS-assigned port using an in-memory
 * database — data/healthsphere.db is never opened or modified.
 *
 * bcrypt cost factor is overridden to 1 for this test file only so the suite
 * runs in seconds rather than minutes.  Production code is not changed.
 */

// Set env vars before requiring anything that reads process.env.
process.env.SESSION_SECRET = "test-session-secret-auth";

const { test, before, after } = require("node:test");
const assert  = require("node:assert/strict");
const http    = require("node:http");
const { createApp }    = require("../server");
const { createTestDb } = require("../test-support/db-factory");

let server;
let baseUrl;
let db;

before(async () => {
  db     = createTestDb();
  const app = createApp(db, process.env.SESSION_SECRET, { bcryptRounds: 1 });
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

// Helper — POST with JSON body, returns { status, body }
async function post(path, payload, cookieHeader) {
  const headers = { "Content-Type": "application/json" };
  if (cookieHeader) headers["Cookie"] = cookieHeader;
  const res  = await fetch(`${baseUrl}${path}`, {
    method:  "POST",
    headers,
    body:    JSON.stringify(payload),
    redirect: "manual",
  });
  return { status: res.status, body: await res.json(), headers: res.headers };
}

// Helper — GET with optional cookie, returns { status, body }
async function get(path, cookieHeader) {
  const headers = {};
  if (cookieHeader) headers["Cookie"] = cookieHeader;
  const res = await fetch(`${baseUrl}${path}`, { headers });
  return { status: res.status, body: await res.json() };
}

async function patch(path, payload, cookieHeader) {
  const headers = { "Content-Type": "application/json" };
  if (cookieHeader) headers["Cookie"] = cookieHeader;
  const res = await fetch(`${baseUrl}${path}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify(payload),
  });
  return { status: res.status, body: await res.json() };
}

// Extract Set-Cookie value from response headers
function extractCookie(headers) {
  const raw = headers.get("set-cookie");
  if (!raw) return null;
  // Return just the sid= part for subsequent requests
  return raw.split(";")[0];
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

test("POST /api/auth/register — success with email", async () => {
  const { status, body } = await post("/api/auth/register", {
    fullName: "Alice Test", identifier: "alice@test.dev",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });
  assert.equal(status, 201);
  assert.equal(body.user.email, "alice@test.dev");
  assert.equal(body.user.name, "Alice Test");
  assert.ok(!("password_hash" in body.user), "password_hash must not be in response");
});

test("POST /api/auth/register — success with mobile", async () => {
  const { status, body } = await post("/api/auth/register", {
    fullName: "Bob Test", identifier: "+15550001001",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });
  assert.equal(status, 201);
  assert.equal(body.user.mobile, "+15550001001");
});

test("POST /api/auth/register — duplicate email returns 409", async () => {
  await post("/api/auth/register", {
    fullName: "Dup", identifier: "dup@test.dev",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });
  const { status, body } = await post("/api/auth/register", {
    fullName: "Dup2", identifier: "dup@test.dev",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });
  assert.equal(status, 409);
  assert.match(body.error, /already exists/);
});

test("POST /api/auth/register — missing fullName returns 400", async () => {
  const { status, body } = await post("/api/auth/register", {
    identifier: "nofull@test.dev",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });
  assert.equal(status, 400);
  assert.match(body.error, /fullName/);
});

test("POST /api/auth/register — missing identifier returns 400", async () => {
  const { status, body } = await post("/api/auth/register", {
    fullName: "No ID",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });
  assert.equal(status, 400);
  assert.match(body.error, /identifier/);
});

test("POST /api/auth/register — invalid identifier returns 400", async () => {
  const { status, body } = await post("/api/auth/register", {
    fullName: "Bad ID", identifier: "not-valid",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });
  assert.equal(status, 400);
  assert.match(body.error, /identifier/);
});

test("POST /api/auth/register — password too short returns 400", async () => {
  const { status, body } = await post("/api/auth/register", {
    fullName: "Short", identifier: "short@test.dev",
    password: "Ab1!567", confirmPassword: "Ab1!567", role: "patient",
  });
  assert.equal(status, 400);
  assert.match(body.error, /8 characters/);
});

test("POST /api/auth/register — password too long (73 bytes) returns 400", async () => {
  const long = "A".repeat(73);
  const { status, body } = await post("/api/auth/register", {
    fullName: "Long", identifier: "long@test.dev",
    password: long, confirmPassword: long, role: "patient",
  });
  assert.equal(status, 400);
  assert.match(body.error, /72 bytes/);
});

test("POST /api/auth/register — password mismatch returns 400", async () => {
  const { status, body } = await post("/api/auth/register", {
    fullName: "Mis", identifier: "mis@test.dev",
    password: "Password1!", confirmPassword: "Different1!", role: "patient",
  });
  assert.equal(status, 400);
  assert.match(body.error, /do not match/);
});

test("POST /api/auth/register — unsupported role returns 400", async () => {
  const { status, body } = await post("/api/auth/register", {
    fullName: "Doc", identifier: "doc@test.dev",
    password: "Password1!", confirmPassword: "Password1!", role: "doctor",
  });
  assert.equal(status, 400);
  assert.match(body.error, /patient/);
});

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

test("POST /api/auth/login — success returns 200 and sets cookie", async () => {
  // Register first
  await post("/api/auth/register", {
    fullName: "Login User", identifier: "loginuser@test.dev",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });

  const { status, body, headers } = await post("/api/auth/login", {
    identifier: "loginuser@test.dev", password: "Password1!",
  });
  assert.equal(status, 200);
  assert.equal(body.user.email, "loginuser@test.dev");
  assert.ok(!("password_hash" in body.user));
  const cookie = extractCookie(headers);
  assert.ok(cookie, "Set-Cookie header should be present");
  assert.match(cookie, /connect\.sid/);
});

test("POST /api/auth/login — wrong password returns 401", async () => {
  await post("/api/auth/register", {
    fullName: "PW User", identifier: "pwuser@test.dev",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });
  const { status, body } = await post("/api/auth/login", {
    identifier: "pwuser@test.dev", password: "WrongPass1!",
  });
  assert.equal(status, 401);
  assert.equal(body.error, "Invalid credentials.");
});

test("POST /api/auth/login — unknown email returns 401", async () => {
  const { status, body } = await post("/api/auth/login", {
    identifier: "nobody@test.dev", password: "Password1!",
  });
  assert.equal(status, 401);
  assert.equal(body.error, "Invalid credentials.");
});

test("POST /api/auth/login — unknown mobile returns 401", async () => {
  const { status, body } = await post("/api/auth/login", {
    identifier: "+19999999999", password: "Password1!",
  });
  assert.equal(status, 401);
  assert.equal(body.error, "Invalid credentials.");
});

// ---------------------------------------------------------------------------
// /api/auth/me
// ---------------------------------------------------------------------------

test("GET /api/auth/me — returns 401 without session", async () => {
  const { status, body } = await get("/api/auth/me");
  assert.equal(status, 401);
  assert.match(body.error, /Authentication required/);
});

test("GET /api/auth/me — returns user with valid session", async () => {
  await post("/api/auth/register", {
    fullName: "Me User", identifier: "meuser@test.dev",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });
  const loginRes = await post("/api/auth/login", {
    identifier: "meuser@test.dev", password: "Password1!",
  });
  const cookie = extractCookie(loginRes.headers);
  assert.ok(cookie);

  const { status, body } = await get("/api/auth/me", cookie);
  assert.equal(status, 200);
  assert.equal(body.user.email, "meuser@test.dev");
  assert.ok(!("password_hash" in body.user));
});

test("PATCH /api/auth/profile — requires authentication", async () => {
  const { status, body } = await patch("/api/auth/profile", { fullName: "Updated Name" });
  assert.equal(status, 401);
  assert.match(body.error, /Authentication required/);
});

test("PATCH /api/auth/profile — updates only the authenticated user's name", async () => {
  await post("/api/auth/register", {
    fullName: "Profile User", identifier: "profileuser@test.dev",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });
  const loginRes = await post("/api/auth/login", {
    identifier: "profileuser@test.dev", password: "Password1!",
  });
  const cookie = extractCookie(loginRes.headers);

  const updated = await patch("/api/auth/profile", { fullName: "  Updated Profile User  " }, cookie);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.user.name, "Updated Profile User");
  assert.equal(updated.body.user.email, "profileuser@test.dev");
  assert.equal(updated.body.user.mobile, null);
  assert.ok(!("password_hash" in updated.body.user));

  const current = await get("/api/auth/me", cookie);
  assert.equal(current.body.user.name, "Updated Profile User");
});

test("PATCH /api/auth/profile — rejects empty or overlong names", async () => {
  await post("/api/auth/register", {
    fullName: "Profile Validation", identifier: "profilevalidation@test.dev",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });
  const loginRes = await post("/api/auth/login", {
    identifier: "profilevalidation@test.dev", password: "Password1!",
  });
  const cookie = extractCookie(loginRes.headers);

  const empty = await patch("/api/auth/profile", { fullName: "   " }, cookie);
  const overlong = await patch("/api/auth/profile", { fullName: "a".repeat(101) }, cookie);
  assert.equal(empty.status, 400);
  assert.equal(overlong.status, 400);
});

// ---------------------------------------------------------------------------
// Logout
// ---------------------------------------------------------------------------

test("POST /api/auth/logout — destroys session", async () => {
  await post("/api/auth/register", {
    fullName: "Logout User", identifier: "logoutuser@test.dev",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });
  const loginRes = await post("/api/auth/login", {
    identifier: "logoutuser@test.dev", password: "Password1!",
  });
  const cookie = extractCookie(loginRes.headers);

  const { status } = await post("/api/auth/logout", {}, cookie);
  assert.equal(status, 200);

  // Session should be gone
  const { status: meStatus } = await get("/api/auth/me", cookie);
  assert.equal(meStatus, 401);
});

test("POST /api/auth/logout — idempotent when not logged in", async () => {
  const { status, body } = await post("/api/auth/logout", {});
  assert.equal(status, 200);
  assert.equal(body.message, "Signed out.");
});

// ---------------------------------------------------------------------------
// Session fixation protection
// ---------------------------------------------------------------------------

test("Login regenerates the session ID", async () => {
  await post("/api/auth/register", {
    fullName: "Fix User", identifier: "fixuser@test.dev",
    password: "Password1!", confirmPassword: "Password1!", role: "patient",
  });

  const login1 = await post("/api/auth/login", {
    identifier: "fixuser@test.dev", password: "Password1!",
  });
  const sid1 = extractCookie(login1.headers);

  await post("/api/auth/logout", {}, sid1);

  const login2 = await post("/api/auth/login", {
    identifier: "fixuser@test.dev", password: "Password1!",
  });
  const sid2 = extractCookie(login2.headers);

  assert.notEqual(sid1, sid2, "session ID must change on each login");
});

// ---------------------------------------------------------------------------
// Malformed JSON
// ---------------------------------------------------------------------------

test("Malformed JSON returns 400 with generic message", async () => {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    "{bad json",
  });
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.match(body.error, /valid JSON/);
});
