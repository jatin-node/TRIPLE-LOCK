import "dotenv/config";
import assert from "node:assert/strict";
import pg from "pg";

const { Client } = pg;
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required; configure it in backend/.env from the team's secured source.");
  process.exitCode = 2;
} else {
  const client = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    await client.query("BEGIN READ ONLY");
    const tableNames = ["users", "devices", "webauthn_credentials", "webauthn_challenges", "auth_transactions", "sessions"];
    const { rows: columns } = await client.query(
      `SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
      [tableNames]
    );
    const available = new Set(columns.map(({ table_name, column_name }) => `${table_name}.${column_name}`));
    const required = [
      "users.id", "users.status", "devices.id", "devices.user_id", "devices.revoked_at",
      "webauthn_credentials.user_id", "webauthn_credentials.device_id", "webauthn_credentials.credential_id",
      "webauthn_credentials.public_key", "webauthn_credentials.sign_count",
      "webauthn_challenges.auth_transaction_id", "webauthn_challenges.challenge",
      "webauthn_challenges.purpose", "webauthn_challenges.expires_at", "webauthn_challenges.consumed_at",
      "auth_transactions.status", "auth_transactions.expires_at", "sessions.device_id",
      "sessions.token_hash", "sessions.expires_at", "sessions.revoked_at",
    ];
    assert.deepEqual(required.filter((column) => !available.has(column)), [], "required M2 columns are present");

    const { rows: constraints } = await client.query(
      `SELECT rel.relname AS table_name, con.contype AS type, pg_get_constraintdef(con.oid) AS definition
       FROM pg_constraint con
       JOIN pg_class rel ON rel.oid = con.conrelid
       JOIN pg_namespace ns ON ns.oid = rel.relnamespace
       WHERE ns.nspname = 'public' AND rel.relname = ANY($1::text[])`,
      [["devices", "webauthn_credentials", "webauthn_challenges", "auth_transactions", "sessions"]]
    );
    const definitions = constraints.map(({ table_name, definition }) => `${table_name} ${definition}`.toLowerCase());
    const has = (pattern, message) => assert.ok(definitions.some((definition) => pattern.test(definition)), message);
    has(/devices.*foreign key \(user_id\).*users/, "device ownership foreign key is present");
    has(/webauthn_credentials.*unique \(credential_id\)/, "credential uniqueness is enforced");
    has(/webauthn_credentials.*foreign key \(user_id\).*users/, "credential owner foreign key is present");
    has(/webauthn_credentials.*foreign key \(device_id\).*devices/, "credential device foreign key is present");
    has(/webauthn_challenges.*unique \(challenge\)/, "challenge uniqueness is enforced");
    has(/webauthn_challenges.*foreign key \(auth_transaction_id\).*auth_transactions/, "challenge transaction foreign key is present");
    has(/sessions.*unique \(token_hash\)/, "session token uniqueness is enforced");
    has(/sessions.*foreign key \(device_id\).*devices/, "session device foreign key is present");

    const { rows: indexes } = await client.query(
      `SELECT tablename, indexdef FROM pg_indexes
       WHERE schemaname = 'public' AND tablename = ANY($1::text[])`,
      [["webauthn_credentials", "webauthn_challenges", "devices", "sessions"]]
    );
    const indexDefinitions = indexes.map(({ indexdef }) => indexdef.toLowerCase());
    assert.ok(indexDefinitions.some((definition) => definition.includes("webauthn_credentials") && definition.includes("(user_id)")));
    assert.ok(indexDefinitions.some((definition) => definition.includes("webauthn_challenges") && definition.includes("(auth_transaction_id)")));
    assert.ok(indexDefinitions.some((definition) => definition.includes("devices") && definition.includes("(user_id)")));
    assert.ok(indexDefinitions.some((definition) => definition.includes("sessions") && definition.includes("(device_id)")));

    await client.query("ROLLBACK");
    console.log("Shared database schema check passed (read-only; no data or schema changes made).");
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch {}
    console.error(`Shared database schema check failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
}
