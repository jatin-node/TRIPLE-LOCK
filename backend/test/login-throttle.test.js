import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { hashThrottleBucket, withLoginThrottle } from "../src/utils/loginThrottle.js";

const migrationPath = fileURLToPath(
  new URL("../database/migrations/002_login_rate_limits.sql", import.meta.url)
);

test("login throttle stores keyed hashes and separates account and IP buckets", () => {
  const secret = "unit-test-secret-that-is-not-used-in-production";
  const account = hashThrottleBucket("account", "person@example.test", secret);
  assert.match(account, /^[a-f0-9]{64}$/);
  assert.equal(account, hashThrottleBucket("account", "person@example.test", secret));
  assert.notEqual(account, hashThrottleBucket("ip", "person@example.test", secret));
  assert.notEqual(account, hashThrottleBucket("account", "other@example.test", secret));
});

test("shared PostgreSQL throttle records failures, clears account failures on success and returns Retry-After", async () => {
  const previousSecret = process.env.LOGIN_THROTTLE_SECRET;
  const previousEnv = process.env.NODE_ENV;
  process.env.LOGIN_THROTTLE_SECRET = "local-test-key-for-throttle-integration-123456";
  process.env.NODE_ENV = "test";
  const database = new PGlite();
  const databasePool = {
    connect: async () => ({
      query: (...args) => database.query(...args),
      release: () => undefined,
    }),
  };

  try {
    await database.exec(await readFile(migrationPath, "utf8"));
    const credentials = { email: "throttle@example.test", ip: "192.0.2.20" };
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await withLoginThrottle(credentials, async ({ recordFailure }) => {
        await recordFailure();
        return { accepted: false };
      }, databasePool);
    }

    await withLoginThrottle(credentials, async ({ clearAccountFailures }) => {
      await clearAccountFailures();
      return { accepted: true };
    }, databasePool);
    const accountHash = hashThrottleBucket("account", credentials.email);
    const accountRow = await database.query(
      "SELECT bucket_hash FROM login_attempt_buckets WHERE bucket_hash = $1",
      [accountHash]
    );
    assert.equal(accountRow.rows.length, 0);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await withLoginThrottle(credentials, async ({ recordFailure }) => {
        await recordFailure();
        return { accepted: false };
      }, databasePool);
    }

    let operationCalled = false;
    await assert.rejects(
      withLoginThrottle(credentials, async () => {
        operationCalled = true;
      }, databasePool),
      (error) => error.statusCode === 429 && error.retryAfterSec > 0
    );
    assert.equal(operationCalled, false);
  } finally {
    await database.close();
    if (previousSecret === undefined) delete process.env.LOGIN_THROTTLE_SECRET;
    else process.env.LOGIN_THROTTLE_SECRET = previousSecret;
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});
