#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";

/**
 * Phase 3 backend tests.
 *
 * These are HTTP integration tests: the real Express app is imported, started
 * on an ephemeral port and called with the built-in `fetch`. The few checks
 * that need a stored document read it through the driver, but every expected
 * status code and error body comes from the real route, middleware and error
 * handler chain.
 *
 * SAFETY CONTRACT (read before running)
 * -------------------------------------
 * 1. The script refuses to start unless NODE_ENV is exactly "test".
 * 2. It refuses to start unless TEST_MONGODB_URI is set. It never falls back to
 *    MONGODB_URI.
 * 3. The database named in TEST_MONGODB_URI must be exactly "retrivium_test".
 *    Any other name is refused before a socket is opened, including the shared
 *    Atlas "test" database, a production database and the database MONGODB_URI
 *    points at.
 * 4. There is no collection-wide delete and no delete by email anywhere. The
 *    cleanup step deletes only the ids this run created.
 * 5. Cleanup runs in a finally block and again on SIGINT/SIGTERM or an
 *    unhandled rejection, so a crash cannot leave fixtures behind.
 *
 * This script needs a DEDICATED TEST DATABASE. Never point it at a database
 * that holds real data. It does not run by itself: a database owner must set
 * the variable and approve the run.
 *
 * Usage (Git Bash):
 *   cd server
 *   NODE_ENV=test TEST_MONGODB_URI="mongodb+srv://.../retrivium_test" npm test
 *
 * Usage (PowerShell):
 *   $env:NODE_ENV="test"
 *   $env:TEST_MONGODB_URI="mongodb+srv://.../retrivium_test"
 *   npm test
 *
 * The other variables in server/.env (MONGODB_URI, JWT_ACCESS_SECRET, ...) are
 * still validated at import time by config/env.js, but MONGODB_URI is never
 * used to connect here.
 */

const TEST_NODE_ENV = "test";
const TEST_DATABASE_NAME = "retrivium_test";
const MONGO_URI_PATTERN = /^mongodb(\+srv)?:\/\/\S+$/;
const DATABASE_NAME_PATTERN = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^/?#]+)/;

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Loaded once so the safety guard can read TEST_MONGODB_URI from server/.env
// when the operator prefers that file. dotenv never overrides a real process
// variable, so an explicit NODE_ENV=test on the command line always wins.
dotenv.config({ path: path.join(serverRoot, ".env"), quiet: true });

const RUN_ID = `${Date.now().toString(36)}${process.pid.toString(36)}`;

const results = [];
const trackedIds = { users: [], items: [], claims: [] };

let activeMongoose = null;
let cleanupPromise = null;
let cleanupState = { done: false, deleted: 0, skipped: false, error: null };

/** Read the database name from a MongoDB connection string, or null. */
function databaseNameFromUri(uri) {
  const match = DATABASE_NAME_PATTERN.exec(uri);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/**
 * Refuse to run unless the environment is explicitly a dedicated test setup.
 * Throws before any import of the app or any database connection.
 *
 * @returns {{uri: string, databaseName: string}}
 */
function readSafetyConfiguration() {
  const problems = [];

  const nodeEnv = String(process.env.NODE_ENV ?? "").trim().toLowerCase();
  if (nodeEnv !== TEST_NODE_ENV) {
    problems.push(
      nodeEnv === "production"
        ? 'NODE_ENV is "production". These tests never run against production.'
        : `NODE_ENV must be exactly "${TEST_NODE_ENV}" (found "${process.env.NODE_ENV ?? "<unset>"}").`,
    );
  }

  const testUri = String(process.env.TEST_MONGODB_URI ?? "").trim();
  const applicationUri = String(process.env.MONGODB_URI ?? "").trim();

  let testDatabase = null;

  if (!testUri) {
    problems.push(
      "TEST_MONGODB_URI is not set. A dedicated test database is required; MONGODB_URI is never used as a fallback.",
    );
  } else if (!MONGO_URI_PATTERN.test(testUri)) {
    problems.push("TEST_MONGODB_URI must be a mongodb:// or mongodb+srv:// connection string.");
  } else {
    testDatabase = databaseNameFromUri(testUri);
    if (!testDatabase) {
      problems.push(
        `TEST_MONGODB_URI must name the database in its path, and that name must be "${TEST_DATABASE_NAME}".`,
      );
    } else if (testDatabase !== TEST_DATABASE_NAME) {
      problems.push(
        `The test database must be exactly "${TEST_DATABASE_NAME}" (found "${testDatabase}"). ` +
          "Production, the shared Atlas \"test\" database and every other name are refused.",
      );
    }
  }

  const applicationDatabase = applicationUri ? databaseNameFromUri(applicationUri) : null;
  if (testDatabase && applicationDatabase && testDatabase === applicationDatabase) {
    problems.push(
      `The test database "${testDatabase}" is the same database MONGODB_URI points at. Use a separate test database.`,
    );
  }
  if (testUri && applicationUri && testUri === applicationUri) {
    problems.push("TEST_MONGODB_URI must not be identical to MONGODB_URI.");
  }

  if (problems.length > 0) {
    const error = new Error(
      ["Safety check failed. The test run did not start:", ...problems.map((line) => `  - ${line}`)].join("\n"),
    );
    error.isSafetyError = true;
    throw error;
  }

  return { uri: testUri, databaseName: testDatabase };
}

/** Async test harness: the callback is awaited and every failure is recorded. */
async function test(name, fn) {
  try {
    await fn();
    results.push({ name, status: "passed" });
    console.log(`  ✓ ${name}`);
  } catch (error) {
    results.push({ name, status: "failed", message: error?.message ?? String(error) });
    console.log(`  ✗ ${name}`);
    console.log(`    ${error?.message ?? error}`);
  }
}

function skip(name, reason) {
  results.push({ name, status: "skipped", message: reason });
  console.log(`  - ${name} (skipped: ${reason})`);
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function clip(text, limit = 400) {
  const value = String(text ?? "");
  return value.length > limit ? `${value.slice(0, limit)}...` : value;
}

/** Record one id created by this run. Cleanup deletes only these ids. */
function trackId(collection, id) {
  const value = typeof id === "string" ? new activeMongoose.Types.ObjectId(id) : id;
  trackedIds[collection].push(value);
}

/**
 * Delete exactly the documents this run created.
 *
 * Directly inserted documents are removed by `_id`. Documents the API created
 * on our behalf (claims, notifications, refresh sessions) are matched only by
 * our own fixture ids, never by a collection-wide filter. Users are created
 * with a per-run unique email address, so no pre-existing account can match.
 */
async function cleanupTrackedDocuments() {
  if (!activeMongoose) return { deleted: 0, skipped: true };

  const connection = activeMongoose.connection;
  if (connection.readyState !== 1 || !connection.db) {
    return { deleted: 0, skipped: true };
  }

  // Last line of defence: never delete from a database other than the test one.
  if (connection.name !== TEST_DATABASE_NAME) {
    throw new Error(
      `Refusing to clean up: connected database is "${connection.name}", expected "${TEST_DATABASE_NAME}".`,
    );
  }

  const db = connection.db;
  const { users, items, claims } = trackedIds;
  const plans = [];

  if (items.length > 0) {
    plans.push(["handoverrecords", { itemId: { $in: items } }]);
    plans.push(["notifications", { relatedItemId: { $in: items } }]);
  }
  if (users.length > 0) {
    plans.push(["notifications", { userId: { $in: users } }]);
    plans.push(["refreshsessions", { user: { $in: users } }]);
  }

  const claimFilters = [];
  if (items.length > 0) claimFilters.push({ itemId: { $in: items } });
  if (users.length > 0) claimFilters.push({ claimantId: { $in: users } });
  if (claimFilters.length > 0) plans.push(["claims", { $or: claimFilters }]);
  if (claims.length > 0) plans.push(["claims", { _id: { $in: claims } }]);

  if (items.length > 0) plans.push(["items", { _id: { $in: items } }]);
  if (users.length > 0) plans.push(["users", { _id: { $in: users } }]);

  let deleted = 0;
  for (const [collectionName, filter] of plans) {
    const outcome = await db.collection(collectionName).deleteMany(filter);
    const count = outcome.deletedCount ?? 0;
    deleted += count;
    if (count > 0) console.log(`  cleanup: removed ${count} document(s) from ${collectionName}`);
  }

  return { deleted, skipped: false };
}

/** Run cleanup at most once, even if several exit paths ask for it. */
function runCleanupOnce() {
  if (cleanupPromise) return cleanupPromise;

  cleanupPromise = (async () => {
    try {
      const outcome = await cleanupTrackedDocuments();
      const trackedCount =
        trackedIds.users.length + trackedIds.items.length + trackedIds.claims.length;

      if (outcome.skipped && trackedCount > 0) {
        // Documents were created but the connection is gone. Report a failure
        // instead of a quiet success, so leftovers get checked by a person.
        const error = new Error(
          `cleanup was skipped while ${trackedCount} tracked document id(s) still existed. ` +
            "Check the test database for leftovers from this run.",
        );
        cleanupState = { done: false, deleted: 0, skipped: true, error };
        console.error(`  cleanup failed: ${error.message}`);
        return;
      }

      cleanupState = { done: true, deleted: outcome.deleted, skipped: outcome.skipped, error: null };
      if (outcome.skipped) {
        console.log("  cleanup: no database connection, nothing to remove");
      } else {
        console.log(`  cleanup: ${outcome.deleted} test document(s) removed`);
      }
    } catch (error) {
      cleanupState = { done: false, deleted: 0, skipped: false, error };
      console.error(`  cleanup failed: ${error.message}`);
    }
  })();

  return cleanupPromise;
}

function closeServer(server) {
  return new Promise((resolve) => {
    if (!server) return resolve();
    server.closeAllConnections?.();
    server.close(() => resolve());
  });
}

function printSummary() {
  const passed = results.filter((item) => item.status === "passed").length;
  const failed = results.filter((item) => item.status === "failed").length;
  const skipped = results.filter((item) => item.status === "skipped").length;

  console.log("\n=== Test Summary ===");
  console.log(`Total: ${results.length}  Passed: ${passed}  Failed: ${failed}  Skipped: ${skipped}`);

  if (failed > 0) {
    console.log("\nFailed tests:");
    for (const item of results.filter((entry) => entry.status === "failed")) {
      console.log(`  - ${item.name}: ${item.message}`);
    }
  }
  if (skipped > 0) {
    console.log("\nSkipped tests:");
    for (const item of results.filter((entry) => entry.status === "skipped")) {
      console.log(`  - ${item.name}: ${item.message}`);
    }
  }
}

async function main() {
  const safety = readSafetyConfiguration();

  console.log("=== Phase 3 Backend Tests ===\n");
  console.log(`NODE_ENV: ${process.env.NODE_ENV}`);
  console.log(`Test database: ${safety.databaseName}`);
  console.log("The connection string is never printed.\n");

  const { default: app } = await import("../app.js");
  const { connectDatabase, disconnectDatabase } = await import("../config/db.js");
  const { default: mongoose } = await import("mongoose");
  const { default: User } = await import("../models/User.js");
  const { default: Item } = await import("../models/Item.js");
  const { issueAccessToken } = await import("../utils/tokens.js");
  const { cloudinaryConfigured } = await import("../utils/cloudinary.js");

  activeMongoose = mongoose;

  let server = null;
  let baseUrl = null;

  try {
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;

    await connectDatabase(safety.uri);

    // Confirm the database the driver actually selected, not just the URI text.
    if (mongoose.connection.name !== TEST_DATABASE_NAME) {
      throw new Error(
        `Refusing to continue: connected database is "${mongoose.connection.name}", expected "${TEST_DATABASE_NAME}".`,
      );
    }

    const db = mongoose.connection.db;
    const cloudinaryReady = cloudinaryConfigured();

    async function api(method, requestPath, options = {}) {
      const { token, body, rawBody, headers = {} } = options;
      const init = { method, headers: { ...headers } };

      if (token) init.headers.authorization = `Bearer ${token}`;
      if (rawBody !== undefined) {
        init.headers["content-type"] = "application/json";
        init.body = rawBody;
      } else if (body !== undefined) {
        init.headers["content-type"] = "application/json";
        init.body = JSON.stringify(body);
      }

      const response = await fetch(`${baseUrl}${requestPath}`, init);
      const text = await response.text();
      const json = text ? parseJson(text) : null;

      return {
        status: response.status,
        body: json,
        text,
        contentType: response.headers.get("content-type") ?? "",
        requestLine: `${method} ${requestPath}`,
      };
    }

    function expectStatus(response, expected) {
      assert.equal(
        response.status,
        expected,
        `${response.requestLine}: expected ${expected}, got ${response.status} ${clip(response.text)}`,
      );
    }

    function expectErrorBody(response, { message, code, status } = {}) {
      if (status !== undefined) expectStatus(response, status);
      assert.equal(
        response.body?.success,
        false,
        `${response.requestLine}: expected success:false ${clip(response.text)}`,
      );
      assert.ok(
        response.body?.error && typeof response.body.error.message === "string",
        `${response.requestLine}: expected an error.message ${clip(response.text)}`,
      );
      if (message !== undefined) {
        assert.equal(
          response.body.error.message,
          message,
          `${response.requestLine}: unexpected error message ${clip(response.text)}`,
        );
      }
      if (code !== undefined) {
        assert.equal(
          response.body.error.code,
          code,
          `${response.requestLine}: unexpected error code ${clip(response.text)}`,
        );
      }
    }

    // ---------------------------------------------------------------------
    // Fixtures. Every value is unique to this run. Users are inserted through
    // the model so the schema runs; items are created through the real API.
    // ---------------------------------------------------------------------
    const passwordHash = await bcrypt.hash("H5-test-password", 10);

    async function seedUser(label, role) {
      const email = `h5.${RUN_ID}.${label}@retrivium.test`;
      const user = await User.create({
        email,
        passwordHash,
        fullName: `H5 ${label}`,
        role,
      });
      trackId("users", user._id);
      return user;
    }

    const studentA = await seedUser("student-a", "student");
    const studentB = await seedUser("student-b", "student");
    const security = await seedUser("security", "security");

    const tokenA = issueAccessToken(studentA);
    const tokenB = issueAccessToken(studentB);
    const tokenSecurity = issueAccessToken(security);

    let itemCounter = 0;
    const insertedItems = [];
    async function createItemAs(user, overrides = {}) {
      itemCounter += 1;
      const token = user === studentA ? tokenA : user === studentB ? tokenB : tokenSecurity;
      const response = await api("POST", "/api/items", {
        token,
        body: {
          name: `H5 ${RUN_ID} item ${itemCounter}`,
          location: "H5 test lab",
          category: "Other",
          status: "lost",
          ...overrides,
        },
      });
      expectStatus(response, 201);
      const item = response.body?.data?.item;
      assert.ok(item?.id, `item creation returned no id ${clip(response.text)}`);
      trackId("items", item.id);
      insertedItems.push(item);
      return item;
    }

    const itemFoundByA = await createItemAs(studentA, { status: "found" });
    const itemLostByA = await createItemAs(studentA, { status: "lost" });
    const itemFoundByB = await createItemAs(studentB, { status: "found" });
    const itemResolvable = await createItemAs(studentA, { status: "found" });
    const itemRejectable = await createItemAs(studentA, { status: "found" });
    const itemImage = await createItemAs(studentA, { status: "found" });

    const validNotes = "It has a blue sticker on the back and my name inside.";

    console.log("Authentication and error handling\n");

    await test("a valid token returns the current user (GET /api/auth/me)", async () => {
      const response = await api("GET", "/api/auth/me", { token: tokenA });
      expectStatus(response, 200);
      assert.equal(response.body?.data?.user?.email, studentA.email);
    });

    await test("a missing token returns 401 NO_ACCESS_TOKEN", async () => {
      const response = await api("GET", "/api/items");
      expectErrorBody(response, {
        status: 401,
        message: "Authentication required.",
        code: "NO_ACCESS_TOKEN",
      });
    });

    await test("a malformed bearer token returns 401 INVALID_ACCESS_TOKEN", async () => {
      const response = await api("GET", "/api/items", { token: "not-a-real-token" });
      expectErrorBody(response, {
        status: 401,
        message: "Invalid or expired access token.",
        code: "INVALID_ACCESS_TOKEN",
      });
    });

    await test("an unauthenticated item list returns 401", async () => {
      const response = await api("GET", "/api/items?limit=1");
      expectErrorBody(response, { status: 401, code: "NO_ACCESS_TOKEN" });
    });

    await test("an unauthenticated item create returns 401", async () => {
      const response = await api("POST", "/api/items", {
        body: { name: "No token", location: "H5 test lab" },
      });
      expectErrorBody(response, { status: 401, code: "NO_ACCESS_TOKEN" });
    });

    await test("an unknown route returns a JSON 404", async () => {
      const response = await api("GET", "/api/h5-unknown-route");
      expectErrorBody(response, { status: 404 });
      assert.ok(
        response.body.error.message.startsWith("Route not found:"),
        `unexpected 404 message ${clip(response.text)}`,
      );
      assert.ok(
        response.contentType.includes("application/json"),
        `404 must be JSON, got ${response.contentType}`,
      );
    });

    await test("a malformed JSON body returns a JSON 400", async () => {
      const response = await api("POST", "/api/items", { token: tokenA, rawBody: '{"name":' });
      expectErrorBody(response, { status: 400 });
      assert.ok(response.contentType.includes("application/json"));
    });

    await test("error responses do not leak internals", async () => {
      const response = await api("POST", "/api/items", { token: tokenA, rawBody: '{"name":' });
      assert.equal(response.body?.success, false);
      for (const leak of ["node_modules", "at Object.", "MongoServerError", "passwordHash"]) {
        assert.ok(!response.text.includes(leak), `response leaked "${leak}": ${clip(response.text)}`);
      }
    });

    console.log("\nItem ownership and validation\n");

    await test("the owner can update their own item (PATCH 200)", async () => {
      const response = await api("PATCH", `/api/items/${itemFoundByA.id}`, {
        token: tokenA,
        body: { name: `H5 ${RUN_ID} renamed by owner` },
      });
      expectStatus(response, 200);
      assert.equal(response.body?.data?.item?.name, `H5 ${RUN_ID} renamed by owner`);
    });

    await test("a student cannot update a foreign item (PATCH 403)", async () => {
      const response = await api("PATCH", `/api/items/${itemFoundByA.id}`, {
        token: tokenB,
        body: { name: "Foreign edit" },
      });
      expectErrorBody(response, {
        status: 403,
        message: "You can only update your own reports.",
      });
    });

    await test("a student cannot set a system-controlled status (PATCH 403)", async () => {
      const response = await api("PATCH", `/api/items/${itemFoundByA.id}`, {
        token: tokenA,
        body: { status: "resolved" },
      });
      expectErrorBody(response, {
        status: 403,
        message: "Students cannot modify system-controlled fields. Contact Security for assistance.",
      });
    });

    await test("security can resolve a found item (PATCH 200)", async () => {
      const response = await api("PATCH", `/api/items/${itemResolvable.id}`, {
        token: tokenSecurity,
        body: { status: "resolved" },
      });
      expectStatus(response, 200);
      assert.equal(response.body?.data?.item?.status, "resolved");
      assert.ok(response.body?.data?.item?.resolvedAt, "resolvedAt must be set by the server");
    });

    await test("an item create with an unknown field returns 400 VALIDATION_ERROR", async () => {
      const response = await api("POST", "/api/items", {
        token: tokenA,
        body: { name: "H5 unknown field", location: "H5 test lab", role: "admin" },
      });
      expectErrorBody(response, { status: 400, code: "VALIDATION_ERROR" });
      assert.ok(
        response.body.error.details?.some((detail) => detail.field === "role"),
        `expected a "role" detail ${clip(response.text)}`,
      );
    });

    await test("an item create with a too-short name returns 400", async () => {
      const response = await api("POST", "/api/items", {
        token: tokenA,
        body: { name: "A", location: "H5 test lab" },
      });
      expectErrorBody(response, { status: 400, code: "VALIDATION_ERROR" });
    });

    await test("an item create with a non-numeric latitude returns 400", async () => {
      const response = await api("POST", "/api/items", {
        token: tokenA,
        body: { name: "H5 bad latitude", location: "H5 test lab", latitude: "north" },
      });
      expectErrorBody(response, { status: 400, code: "VALIDATION_ERROR" });
    });

    await test("an empty item update returns 400", async () => {
      const response = await api("PATCH", `/api/items/${itemFoundByA.id}`, {
        token: tokenA,
        body: {},
      });
      expectErrorBody(response, {
        status: 400,
        message: "No valid fields to update.",
      });
    });

    console.log("\nClaim evidence validation\n");

    await test("empty claim evidence returns 400 with a notes detail", async () => {
      const response = await api("POST", "/api/claims", {
        token: tokenB,
        body: { itemId: itemFoundByA.id, notes: "" },
      });
      expectErrorBody(response, { status: 400, code: "VALIDATION_ERROR" });
      assert.ok(
        response.body.error.details?.some((detail) => detail.field === "notes"),
        `expected a "notes" detail ${clip(response.text)}`,
      );
    });

    await test("19-character claim evidence returns 400", async () => {
      const response = await api("POST", "/api/claims", {
        token: tokenB,
        body: { itemId: itemFoundByA.id, notes: "x".repeat(19) },
      });
      expectErrorBody(response, { status: 400, code: "VALIDATION_ERROR" });
    });

    await test("4001-character claim evidence returns 400", async () => {
      const response = await api("POST", "/api/claims", {
        token: tokenB,
        body: { itemId: itemFoundByA.id, notes: "x".repeat(4001) },
      });
      expectErrorBody(response, { status: 400, code: "VALIDATION_ERROR" });
    });

    await test("a claim on your own item returns 403", async () => {
      const response = await api("POST", "/api/claims", {
        token: tokenA,
        body: { itemId: itemFoundByA.id, notes: validNotes },
      });
      expectErrorBody(response, {
        status: 403,
        message: "You cannot claim your own report.",
      });
    });

    await test("a claim on a lost item returns 400", async () => {
      const response = await api("POST", "/api/claims", {
        token: tokenB,
        body: { itemId: itemLostByA.id, notes: validNotes },
      });
      expectErrorBody(response, {
        status: 400,
        message: "Claims can only be filed on found items.",
      });
    });

    let approvedClaimId = null;

    await test("a valid claim returns 201 with status pending", async () => {
      const response = await api("POST", "/api/claims", {
        token: tokenB,
        body: { itemId: itemFoundByA.id, notes: validNotes },
      });
      expectStatus(response, 201);
      const claim = response.body?.data?.claim;
      assert.equal(claim?.status, "pending");
      assert.equal(claim?.claimantId, String(studentB._id));
      assert.equal(claim?.itemId, itemFoundByA.id);
      approvedClaimId = claim.id;
      trackId("claims", claim.id);
    });

    await test("a duplicate active claim returns 409", async () => {
      const response = await api("POST", "/api/claims", {
        token: tokenB,
        body: { itemId: itemFoundByA.id, notes: validNotes },
      });
      expectErrorBody(response, { status: 409 });
    });

    await test("a student cannot approve a claim (403 INSUFFICIENT_ROLE)", async () => {
      const response = await api("POST", `/api/claims/${approvedClaimId}/approve`, {
        token: tokenB,
      });
      expectErrorBody(response, {
        status: 403,
        message: "You do not have access to this resource.",
        code: "INSUFFICIENT_ROLE",
      });
    });

    await test("security cannot approve their own claim (403)", async () => {
      const ownClaim = await api("POST", "/api/claims", {
        token: tokenSecurity,
        body: { itemId: itemFoundByB.id, notes: validNotes },
      });
      expectStatus(ownClaim, 201);
      trackId("claims", ownClaim.body.data.claim.id);

      const response = await api(
        "POST",
        `/api/claims/${ownClaim.body.data.claim.id}/approve`,
        { token: tokenSecurity },
      );
      expectErrorBody(response, {
        status: 403,
        message: "You cannot approve your own claim.",
      });
    });

    await test("security approves a claim (200 approved + notification)", async () => {
      const response = await api("POST", `/api/claims/${approvedClaimId}/approve`, {
        token: tokenSecurity,
      });
      expectStatus(response, 200);
      const claim = response.body?.data?.claim;
      assert.equal(claim?.status, "approved");
      assert.equal(claim?.reviewedBy, String(security._id));
      assert.equal(claim?.item?.recoveryState, "claim_approved");

      const notification = await db.collection("notifications").findOne({
        userId: studentB._id,
        relatedClaimId: new activeMongoose.Types.ObjectId(approvedClaimId),
      });
      assert.ok(notification, "an approval notification must be stored for the claimant");
      assert.equal(notification.type, "claim_approved");
    });

    await test("security rejects a claim with feedback (200 rejected)", async () => {
      const created = await api("POST", "/api/claims", {
        token: tokenB,
        body: { itemId: itemRejectable.id, notes: validNotes },
      });
      expectStatus(created, 201);
      const claimId = created.body.data.claim.id;
      trackId("claims", claimId);

      const response = await api("POST", `/api/claims/${claimId}/reject`, {
        token: tokenSecurity,
        body: { rejectionReason: "The description does not match the item." },
      });
      expectStatus(response, 200);
      const claim = response.body?.data?.claim;
      assert.equal(claim?.status, "rejected");
      assert.equal(claim?.rejectionReason, "The description does not match the item.");
    });

    await test("the claim list is scoped to the caller", async () => {
      const response = await api("GET", "/api/claims", { token: tokenB });
      expectStatus(response, 200);
      const claims = response.body?.data?.claims ?? [];
      assert.ok(claims.length > 0, "the claimant should see their own claims");
      for (const claim of claims) {
        assert.equal(
          claim.claimantId,
          String(studentB._id),
          "a student must never receive another user's claim",
        );
      }
    });

    console.log("\nImage ownership and canonical ids\n");

    const canonicalOf = (id) => `retrivium/items/${id}/photo`;

    await test("an unauthenticated image-url request returns 401", async () => {
      const response = await api(
        "GET",
        `/api/items/image-url?publicId=${encodeURIComponent(canonicalOf(itemImage.id))}`,
      );
      expectErrorBody(response, { status: 401, code: "NO_ACCESS_TOKEN" });
    });

    await test("image-url without publicId returns 400", async () => {
      const response = await api("GET", "/api/items/image-url", { token: tokenA });
      expectErrorBody(response, {
        status: 400,
        message: "publicId is required.",
      });
    });

    await test("image-url with an unknown publicId returns 404", async () => {
      const unknown = canonicalOf("000000000000000000000000");
      const response = await api("GET", `/api/items/image-url?publicId=${encodeURIComponent(unknown)}`, {
        token: tokenA,
      });
      expectErrorBody(response, { status: 404, message: "Image not found." });
    });

    await test("image-url refuses a non-canonical stored public id (404)", async () => {
      const doubled = `retrivium/items/${canonicalOf(itemImage.id)}`;
      await Item.updateOne({ _id: itemImage.id }, { $set: { imagePublicId: doubled } });

      const response = await api("GET", `/api/items/image-url?publicId=${encodeURIComponent(doubled)}`, {
        token: tokenA,
      });
      expectErrorBody(response, { status: 404, message: "Image not found." });
    });

    await test("upload-signature is refused for a foreign item", async () => {
      const response = await api(
        "GET",
        `/api/items/upload-signature?itemId=${itemImage.id}`,
        { token: tokenB },
      );
      // When Cloudinary is not configured the route reports 503 before the
      // ownership check; either way nothing is signed for a foreign item.
      expectStatus(response, cloudinaryReady ? 403 : 503);
      assert.equal(response.body?.success, false);
    });

    if (cloudinaryReady) {
      await test("upload-signature returns the canonical public id for the owner", async () => {
        const response = await api(
          "GET",
          `/api/items/upload-signature?itemId=${itemImage.id}`,
          { token: tokenA },
        );
        expectStatus(response, 200);
        const data = response.body?.data;
        assert.equal(data?.publicId, canonicalOf(itemImage.id));
        assert.ok(/^[a-f0-9]{40}$/.test(String(data?.signature)), "signature must be a SHA-1 hex digest");
        assert.ok(Number.isInteger(data?.timestamp), "timestamp must be an integer");
        assert.equal(data?.folder, undefined, "the response must not carry a folder field");
      });
    } else {
      skip(
        "upload-signature returns the canonical public id for the owner",
        "Cloudinary is not configured in this environment",
      );
    }

    // Route order: the Cloudinary configuration gate runs first, then the
    // owner lookup. With credentials the route reaches the ownership check and
    // refuses with 403. Without them it stops at 503 before any lookup. Neither
    // branch reaches deleteFromCloudinary, so no network call is made.
    if (cloudinaryReady) {
      await test("deleting another owner's image is refused with 403", async () => {
        const response = await api(
          "DELETE",
          `/api/items/image/${encodeURIComponent(canonicalOf(itemImage.id))}`,
          { token: tokenB },
        );
        expectErrorBody(response, {
          status: 403,
          message: "You can only delete images for your own items.",
        });
      });
    } else {
      await test("deleting an image returns 503 while Cloudinary is unconfigured", async () => {
        const response = await api(
          "DELETE",
          `/api/items/image/${encodeURIComponent(canonicalOf(itemImage.id))}`,
          { token: tokenB },
        );
        expectErrorBody(response, { status: 503 });
      });
    }

    await test("an unauthenticated image delete returns 401", async () => {
      const response = await api(
        "DELETE",
        `/api/items/image/${encodeURIComponent(canonicalOf(itemImage.id))}`,
      );
      expectErrorBody(response, { status: 401, code: "NO_ACCESS_TOKEN" });
    });

    if (!cloudinaryReady) {
      await test("an unconfigured image endpoint returns a sanitised 503", async () => {
        const response = await api(
          "GET",
          `/api/items/upload-signature?itemId=${itemImage.id}`,
          { token: tokenA },
        );
        expectStatus(response, 503);
        assert.equal(response.body?.success, false);
        assert.ok(
          !response.body?.error?.details,
          "the error body must not expose internal details",
        );
      });
    } else {
      skip(
        "an unconfigured image endpoint returns a sanitised 503",
        "Cloudinary is configured in this environment",
      );
    }

    console.log("\nHardening: identifiers, search, reference tags and null patches\n");

    await test("an item lookup with a malformed id returns 400 INVALID_IDENTIFIER", async () => {
      const response = await api("GET", "/api/items/not-an-object-id", { token: tokenA });
      expectErrorBody(response, { status: 400, code: "INVALID_IDENTIFIER" });
    });

    await test("an item update with a malformed id returns 400 INVALID_IDENTIFIER", async () => {
      const response = await api("PATCH", "/api/items/not-an-object-id", {
        token: tokenA,
        body: { name: "H5 bad id" },
      });
      expectErrorBody(response, { status: 400, code: "INVALID_IDENTIFIER" });
    });

    await test("a claim with a malformed itemId returns 400 INVALID_IDENTIFIER", async () => {
      const response = await api("POST", "/api/claims", {
        token: tokenB,
        body: { itemId: "not-an-object-id", notes: validNotes },
      });
      expectErrorBody(response, { status: 400, code: "INVALID_IDENTIFIER" });
    });

    await test("a claim list filtered by a malformed itemId returns 400", async () => {
      const response = await api("GET", "/api/claims?itemId=not-an-object-id", {
        token: tokenSecurity,
      });
      expectErrorBody(response, { status: 400, code: "INVALID_IDENTIFIER" });
    });

    await test("a notification with a malformed id returns 400 INVALID_IDENTIFIER", async () => {
      const response = await api("PATCH", "/api/notifications/not-an-object-id/read", {
        token: tokenA,
      });
      expectErrorBody(response, { status: 400, code: "INVALID_IDENTIFIER" });
    });

    await test("regex metacharacters in search are matched literally", async () => {
      const response = await api("GET", `/api/items?search=${encodeURIComponent(".*")}`, {
        token: tokenA,
      });
      expectStatus(response, 200);
      assert.equal(
        response.body?.data?.pagination?.total,
        0,
        `".*" must not match every item ${clip(response.text)}`,
      );
    });

    await test("an unbalanced group in search does not crash the API", async () => {
      const response = await api("GET", `/api/items?search=${encodeURIComponent("(unclosed")}`, {
        token: tokenA,
      });
      expectStatus(response, 200);
      assert.ok(Array.isArray(response.body?.data?.items));
    });

    await test("search still finds an item by a literal name fragment", async () => {
      const response = await api(
        "GET",
        `/api/items?search=${encodeURIComponent(`H5 ${RUN_ID} item`)}`,
        { token: tokenA },
      );
      expectStatus(response, 200);
      assert.ok(response.body?.data?.pagination?.total >= 1, "the fixture items must be found");
    });

    await test("a null on a non-nullable field returns 400 VALIDATION_ERROR", async () => {
      const response = await api("PATCH", `/api/items/${itemLostByA.id}`, {
        token: tokenA,
        body: { name: null },
      });
      expectErrorBody(response, { status: 400, code: "VALIDATION_ERROR" });
      assert.ok(
        response.body?.error?.details?.some((detail) => detail.field === "name"),
        `expected a "name" detail ${clip(response.text)}`,
      );
    });

    await test("description:null clears the description instead of being ignored", async () => {
      const created = await createItemAs(studentA, { description: "H5 text to clear" });
      const response = await api("PATCH", `/api/items/${created.id}`, {
        token: tokenA,
        body: { description: null },
      });
      expectStatus(response, 200);
      assert.equal(response.body?.data?.item?.description, null);
    });

    await test("clearing one coordinate alone returns 400 INVALID_COORDINATES", async () => {
      const created = await createItemAs(studentA, { latitude: 12.9, longitude: 77.6 });
      const response = await api("PATCH", `/api/items/${created.id}`, {
        token: tokenA,
        body: { latitude: null },
      });
      expectErrorBody(response, { status: 400, code: "INVALID_COORDINATES" });
    });

    await test("clearing both coordinates together succeeds (200, both null)", async () => {
      const created = await createItemAs(studentA, { latitude: 12.9, longitude: 77.6 });
      const response = await api("PATCH", `/api/items/${created.id}`, {
        token: tokenA,
        body: { latitude: null, longitude: null },
      });
      expectStatus(response, 200);
      assert.equal(response.body?.data?.item?.latitude, null);
      assert.equal(response.body?.data?.item?.longitude, null);
    });

    await test("item create refuses a client-supplied imagePublicId (400)", async () => {
      const response = await api("POST", "/api/items", {
        token: tokenA,
        body: {
          name: `H5 ${RUN_ID} image probe`,
          location: "H5 test lab",
          imagePublicId: "retrivium/items/000000000000000000000000/photo",
        },
      });
      expectErrorBody(response, { status: 400, code: "INVALID_IMAGE_PUBLIC_ID" });
    });

    await test("the reference-tag unique index rejects a duplicate insert", async () => {
      const existing = insertedItems[0];
      let failure = null;

      try {
        await Item.create({
          referenceTag: existing.referenceTag,
          reporterId: studentA._id,
          name: "H5 duplicate tag probe",
          location: "H5 test lab",
          category: "Other",
          status: "lost",
        });
      } catch (error) {
        failure = error;
      }

      assert.equal(failure?.code, 11000, "the unique index must reject a duplicate reference tag");
    });

    await test("concurrent creates return distinct reference tags", async () => {
      const requests = Array.from({ length: 6 }, (_, index) =>
        api("POST", "/api/items", {
          token: tokenA,
          body: { name: `H5 ${RUN_ID} parallel ${index}`, location: "H5 test lab" },
        }),
      );

      const responses = await Promise.all(requests);
      const tags = new Set();

      for (const response of responses) {
        expectStatus(response, 201);
        const item = response.body?.data?.item;
        assert.ok(item?.referenceTag, `missing reference tag ${clip(response.text)}`);
        trackId("items", item.id);
        insertedItems.push(item);
        tags.add(item.referenceTag);
      }

      assert.equal(tags.size, responses.length, "reference tags must be unique");
    });

    console.log("\nPersistence checks\n");

    await test("the API stored exactly the fixture items", async () => {
      const stored = await db
        .collection("items")
        .find({ _id: { $in: trackedIds.items } })
        .toArray();
      assert.equal(stored.length, insertedItems.length);
      for (const item of stored) {
        assert.ok(
          String(item.name).startsWith(`H5 ${RUN_ID}`),
          `unexpected item name in the fixture id set: ${item.name}`,
        );
      }
    });

    await test("the stored claim carries the validated evidence", async () => {
      const stored = await db
        .collection("claims")
        .findOne({ _id: new activeMongoose.Types.ObjectId(approvedClaimId) });
      assert.ok(stored, "the approved claim must still exist");
      const evidence = JSON.parse(stored.notes);
      assert.equal(evidence.notes, validNotes);
      assert.equal(stored.status, "approved");
    });
  } finally {
    await runCleanupOnce();
    await closeServer(server);
    // Close whatever connection Mongoose actually holds, even when the
    // post-connect database-name guard rejected it or connectDatabase() threw
    // after opening a socket. disconnectDatabase() is a no-op at readyState 0,
    // so this is safe when nothing was opened.
    await disconnectDatabase().catch(() => {});
    printSummary();
  }

  const failed = results.filter((item) => item.status === "failed").length;
  if (failed > 0 || cleanupState.error) {
    process.exitCode = 1;
  }
}

process.on("SIGINT", async () => {
  console.warn("\nInterrupted. Removing test documents...");
  await runCleanupOnce();
  process.exit(130);
});

process.on("SIGTERM", async () => {
  console.warn("\nTerminated. Removing test documents...");
  await runCleanupOnce();
  process.exit(143);
});

// A rejected promise outside the awaited chain must not skip cleanup.
process.on("unhandledRejection", async (reason) => {
  console.error("Unhandled rejection:", reason);
  await runCleanupOnce();
  process.exit(1);
});

main().catch(async (error) => {
  console.error(`\nTest run failed: ${error?.message ?? error}`);
  // A safety refusal happens before any connection, so there is nothing to
  // clean up. Only touch the database when the run actually started.
  if (activeMongoose) await runCleanupOnce();
  process.exitCode = 1;
});
