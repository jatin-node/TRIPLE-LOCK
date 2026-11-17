import { createHmac } from "node:crypto";
import pool from "../config/database.js";

const WINDOW_MINUTES = 15;
const LIMITS = { account: 5, ip: 20 };

const getKeySecret = () => {
  const secret = process.env.LOGIN_THROTTLE_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("LOGIN_THROTTLE_SECRET is required in production");
  }
  return "local-development-only-login-throttle-key";
};

export const hashThrottleBucket = (kind, value, secret = getKeySecret()) =>
  createHmac("sha256", secret).update(`${kind}:${value}`).digest("hex");

const rateLimitError = (retryAfterSec) =>
  Object.assign(new Error("Too many failed attempts. Please try again later."), {
    statusCode: 429,
    retryAfterSec,
  });

/**
 * Serialize attempts sharing an account/IP bucket and persist failures in
 * PostgreSQL so limits survive restarts and are shared by all API instances.
 * The callback must return a value for both success and authentication failure;
 * throwing rolls back the counters and should be reserved for infrastructure errors.
 */
export const withLoginThrottle = async ({ email, ip }, operation, database = pool) => {
  const accountHash = hashThrottleBucket("account", email);
  const ipHash = hashThrottleBucket("ip", ip);
  const entries = [
    { hash: accountHash, kind: "account", max: LIMITS.account },
    { hash: ipHash, kind: "ip", max: LIMITS.ip },
  ].sort((left, right) => left.hash.localeCompare(right.hash));
  const client = await database.connect();
  let transactionOpen = false;

  try {
    await client.query("BEGIN");
    transactionOpen = true;

    // Insert in stable order before locking in the same stable order to avoid
    // deadlocks when requests share only one of their two buckets.
    for (const entry of entries) {
      await client.query(
        `INSERT INTO login_attempt_buckets (bucket_hash, failure_count, expires_at)
         VALUES ($1, 0, NOW() + INTERVAL '15 minutes')
         ON CONFLICT (bucket_hash) DO NOTHING`,
        [entry.hash]
      );
    }
    const rows = await client.query(
      `SELECT bucket_hash, failure_count, expires_at
       FROM login_attempt_buckets
       WHERE bucket_hash = ANY($1::text[])
       ORDER BY bucket_hash
       FOR UPDATE`,
      [entries.map((entry) => entry.hash)]
    );

    const now = Date.now();
    for (const entry of entries) {
      const row = rows.rows.find((candidate) => candidate.bucket_hash === entry.hash);
      if (row && new Date(row.expires_at).getTime() > now && Number(row.failure_count) >= entry.max) {
        const retryAfterSec = Math.max(1, Math.ceil((new Date(row.expires_at).getTime() - now) / 1000));
        await client.query("ROLLBACK");
        transactionOpen = false;
        throw rateLimitError(retryAfterSec);
      }
    }

    const result = await operation({
      client,
      recordFailure: async () => {
        await client.query(
          `UPDATE login_attempt_buckets
           SET failure_count = CASE WHEN expires_at <= NOW() THEN 1 ELSE failure_count + 1 END,
               window_started_at = CASE WHEN expires_at <= NOW() THEN NOW() ELSE window_started_at END,
               expires_at = CASE WHEN expires_at <= NOW()
                 THEN NOW() + INTERVAL '15 minutes' ELSE expires_at END
           WHERE bucket_hash = ANY($1::text[])`,
          [entries.map((entry) => entry.hash)]
        );
      },
      clearAccountFailures: async () => {
        await client.query(
          "DELETE FROM login_attempt_buckets WHERE bucket_hash = $1",
          [accountHash]
        );
      },
      clearEmptyIpBucket: async () => {
        await client.query(
          "DELETE FROM login_attempt_buckets WHERE bucket_hash = $1 AND failure_count = 0",
          [ipHash]
        );
      },
    });
    await client.query("COMMIT");
    transactionOpen = false;
    return result;
  } catch (error) {
    if (transactionOpen) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Preserve the original failure; the connection will be released below.
      }
    }
    throw error;
  } finally {
    client.release();
  }
};

export const pruneLoginThrottleBuckets = async (database = pool) => {
  await database.query(
    "DELETE FROM login_attempt_buckets WHERE expires_at < NOW() - INTERVAL '1 day'"
  );
};
