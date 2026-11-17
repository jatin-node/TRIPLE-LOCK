import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const migrationPath = fileURLToPath(
  new URL("../database/migrations/001_initial_schema.sql", import.meta.url)
);
const loginLimitMigrationPath = fileURLToPath(
  new URL("../database/migrations/002_login_rate_limits.sql", import.meta.url)
);

test("PostgreSQL migrations apply and enforce WebAuthn and login-limit integrity rules", async () => {
  const database = new PGlite();
  try {
    const migration = await readFile(migrationPath, "utf8");
    await database.exec(migration);
    await database.exec(await readFile(loginLimitMigrationPath, "utf8"));

    const { rows: tableRows } = await database.query(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public'
       ORDER BY tablename`
    );
    assert.equal(tableRows.length, 11, "the migrations create the ten core tables and shared login-limit table");

    const { rows: indexRows } = await database.query(
      `SELECT tablename, indexdef FROM pg_indexes WHERE schemaname = 'public'`
    );
    const indexes = indexRows.map((row) => row.indexdef.toLowerCase());
    assert.ok(indexes.some((definition) => definition.includes("webauthn_credentials") && definition.includes("(user_id)")));
    assert.ok(indexes.some((definition) => definition.includes("webauthn_challenges") && definition.includes("(auth_transaction_id)")));
    assert.ok(indexes.some((definition) => definition.includes("devices") && definition.includes("(user_id)")));
    assert.ok(indexes.some((definition) => definition.includes("sessions") && definition.includes("(device_id)")));
    assert.ok(indexes.some((definition) => definition.includes("login_attempt_buckets") && definition.includes("(expires_at)")));

    const { rows: bucketRows } = await database.query(
      `INSERT INTO login_attempt_buckets (bucket_hash, failure_count, expires_at)
       VALUES ($1, 0, NOW() + INTERVAL '15 minutes') RETURNING bucket_hash`,
      ["a".repeat(64)]
    );
    assert.equal(bucketRows[0].bucket_hash, "a".repeat(64));
    await assert.rejects(
      database.query(
        `INSERT INTO login_attempt_buckets (bucket_hash, failure_count, expires_at)
         VALUES ('short-key', 0, NOW() + INTERVAL '15 minutes')`
      ),
      (error) => error.code === "23514",
      "login limiter keys must be fixed-length keyed hashes"
    );

    const { rows: userRows } = await database.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ('Integrity Test', 'integrity@example.test', 'not-a-real-hash')
       RETURNING id`
    );
    const userId = userRows[0].id;
    const { rows: deviceRows } = await database.query(
      `INSERT INTO devices (user_id, device_name, device_type)
       VALUES ($1, 'Test passkey', 'WEBAUTHN') RETURNING id`,
      [userId]
    );
    const deviceId = deviceRows[0].id;

    await database.query(
      `INSERT INTO webauthn_credentials
       (user_id, device_id, credential_id, public_key, sign_count)
       VALUES ($1, $2, 'credential-1', decode('01', 'hex'), 0)`,
      [userId, deviceId]
    );
    await assert.rejects(
      database.query(
        `INSERT INTO webauthn_credentials
         (user_id, device_id, credential_id, public_key, sign_count)
         VALUES ($1, $2, 'credential-1', decode('02', 'hex'), 0)`,
        [userId, deviceId]
      ),
      (error) => error.code === "23505",
      "duplicate credential IDs must be rejected"
    );
    await assert.rejects(
      database.query(
        `INSERT INTO webauthn_credentials
         (user_id, credential_id, public_key, sign_count)
         VALUES ($1, 'credential-negative-counter', decode('01', 'hex'), -1)`,
        [userId]
      ),
      (error) => error.code === "23514",
      "negative authenticator counters must be rejected"
    );

    const { rows: transactionRows } = await database.query(
      `INSERT INTO auth_transactions (user_id, purpose, expires_at)
       VALUES ($1, 'REGISTRATION', NOW() + INTERVAL '5 minutes')
       RETURNING id`,
      [userId]
    );
    const transactionId = transactionRows[0].id;
    await database.query(
      `INSERT INTO webauthn_challenges
       (auth_transaction_id, user_id, challenge, purpose, expires_at)
       VALUES ($1, $2, 'challenge-1', 'REGISTRATION', NOW() + INTERVAL '5 minutes')`,
      [transactionId, userId]
    );
    await assert.rejects(
      database.query(
        `INSERT INTO webauthn_challenges
         (auth_transaction_id, user_id, challenge, purpose, expires_at)
         VALUES ($1, $2, 'challenge-1', 'REGISTRATION', NOW() + INTERVAL '5 minutes')`,
        [transactionId, userId]
      ),
      (error) => error.code === "23505",
      "challenge values must be unique"
    );

    await database.query(
      `INSERT INTO sessions (user_id, device_id, token_hash, expires_at)
       VALUES ($1, $2, 'hashed-token-1', NOW() + INTERVAL '1 day')`,
      [userId, deviceId]
    );
    await assert.rejects(
      database.query(
        `INSERT INTO sessions (user_id, device_id, token_hash, expires_at)
         VALUES ($1, $2, 'hashed-token-1', NOW() + INTERVAL '1 day')`,
        [userId, deviceId]
      ),
      (error) => error.code === "23505",
      "session-token hashes must be unique"
    );

    await assert.rejects(
      database.query(
        `INSERT INTO webauthn_challenges
         (auth_transaction_id, challenge, purpose, expires_at)
         VALUES (gen_random_uuid(), 'orphan-challenge', 'REGISTRATION', NOW() + INTERVAL '5 minutes')`
      ),
      (error) => error.code === "23503",
      "a challenge cannot reference a missing authentication transaction"
    );
  } finally {
    await database.close();
  }
});
