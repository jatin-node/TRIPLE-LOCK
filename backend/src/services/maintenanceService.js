import pool from "../config/database.js";
import { pruneLoginThrottleBuckets } from "../utils/loginThrottle.js";

export const runMaintenance = async () => {
  await pool.query(
    `UPDATE auth_transactions
     SET status = 'EXPIRED'
     WHERE status = 'PENDING' AND expires_at <= NOW()`
  );
  await pool.query(
    "DELETE FROM webauthn_challenges WHERE expires_at < NOW() - INTERVAL '30 days'"
  );
  await pool.query(
    "DELETE FROM otp_challenges WHERE expires_at < NOW() - INTERVAL '30 days'"
  );
  await pruneLoginThrottleBuckets(pool);
};
