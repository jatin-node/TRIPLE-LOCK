import "dotenv/config";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pool from "../src/config/database.js";

const migrationPath = fileURLToPath(
  new URL("../database/migrations/002_login_rate_limits.sql", import.meta.url)
);
const client = await pool.connect();

try {
  await client.query("BEGIN");
  await client.query(await readFile(migrationPath, "utf8"));
  await client.query("COMMIT");
  process.stdout.write("Applied migration 002_login_rate_limits.sql\n");
} catch (error) {
  await client.query("ROLLBACK");
  process.stderr.write(`Migration 002 failed: ${error.message}\n`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
