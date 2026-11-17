import { timingSafeEqual } from "node:crypto";
import pool from "../config/database.js";

export const getActiveOtp = async (transactionId, purpose, client = pool) => {
  const result = await client.query(
    `SELECT id, code_hash, attempts, max_attempts, expires_at, consumed_at
     FROM otp_challenges
     WHERE auth_transaction_id = $1 AND purpose = $2 AND consumed_at IS NULL
     ORDER BY created_at DESC
     LIMIT 1
     FOR UPDATE`,
    [transactionId, purpose],
  );
  return result.rows[0] || null;
};

export const invalidateActiveOtps = async (transactionId, purpose) => {
  await pool.query(
    `UPDATE otp_challenges SET consumed_at = NOW()
     WHERE auth_transaction_id = $1 AND purpose = $2 AND consumed_at IS NULL`,
    [transactionId, purpose],
  );
};

export const createOtpChallenge = async ({ transactionId, userId, email, purpose, codeHash }) => {
  const result = await pool.query(
    `INSERT INTO otp_challenges
       (auth_transaction_id, user_id, email, purpose, code_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '10 minutes')
     RETURNING id, expires_at`,
    [transactionId, userId, email, purpose, codeHash],
  );
  return result.rows[0];
};

export const verifyOtpChallenge = async ({ transactionId, purpose, codeHash }) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const challenge = await getActiveOtp(transactionId, purpose, client);
    if (!challenge) {
      await client.query("ROLLBACK");
      return { valid: false, reason: "missing" };
    }

    if (new Date(challenge.expires_at) <= new Date()) {
      await client.query("UPDATE otp_challenges SET consumed_at = NOW() WHERE id = $1", [challenge.id]);
      await client.query("COMMIT");
      return { valid: false, reason: "expired" };
    }

    if (challenge.attempts >= challenge.max_attempts) {
      await client.query("COMMIT");
      return { valid: false, reason: "locked" };
    }

    const storedHash = Buffer.from(challenge.code_hash, "hex");
    const suppliedHash = Buffer.from(codeHash, "hex");
    const matches = storedHash.length === suppliedHash.length && timingSafeEqual(storedHash, suppliedHash);
    if (!matches) {
      await client.query("UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = $1", [challenge.id]);
      await client.query("COMMIT");
      return { valid: false, reason: "invalid" };
    }

    await client.query("UPDATE otp_challenges SET consumed_at = NOW() WHERE id = $1", [challenge.id]);
    await client.query(
      `UPDATE auth_transactions
       SET mfa_verified_at = NOW(), completed_factors = array_append(completed_factors, 'EMAIL_OTP')
       WHERE id = $1`,
      [transactionId],
    );
    if (purpose === "MFA_ENROLLMENT") {
      await client.query(
        `INSERT INTO mfa_methods (user_id, type, enabled, verified_at)
         VALUES ((SELECT user_id FROM auth_transactions WHERE id = $1), 'EMAIL_OTP', TRUE, NOW())
         ON CONFLICT (user_id, type) DO UPDATE
         SET enabled = TRUE, verified_at = NOW(), updated_at = NOW()`,
        [transactionId],
      );
    } else if (purpose === "REGISTRATION") {
      await client.query(
        `UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW())
         WHERE id = (SELECT user_id FROM auth_transactions WHERE id = $1)`,
        [transactionId],
      );
    }
    await client.query("COMMIT");
    return { valid: true };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const getTotpMethod = async (userId, lock = false, client = pool) => {
  const result = await client.query(
    `SELECT id, encrypted_secret, enabled, last_totp_step
     FROM mfa_methods WHERE user_id = $1 AND type = 'TOTP'${lock ? " FOR UPDATE" : ""}`,
    [userId],
  );
  return result.rows[0] || null;
};

export const saveTotpSecret = async (userId, encryptedSecret) => {
  await pool.query(
    `INSERT INTO mfa_methods (user_id, type, encrypted_secret, enabled)
     VALUES ($1, 'TOTP', $2, FALSE)
     ON CONFLICT (user_id, type) DO UPDATE
     SET encrypted_secret = EXCLUDED.encrypted_secret, enabled = FALSE,
         verified_at = NULL, updated_at = NOW()`,
    [userId, encryptedSecret],
  );
};

export const enableTotp = async (userId, transactionId, step, recoveryCodeHashes) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `UPDATE mfa_methods
       SET enabled = TRUE, verified_at = NOW(), last_totp_step = $2, updated_at = NOW()
       WHERE user_id = $1 AND type = 'TOTP'`,
      [userId, step],
    );
    await client.query(
      `UPDATE auth_transactions
       SET mfa_verified_at = NOW(), completed_factors = array_append(completed_factors, 'TOTP')
       WHERE id = $1`,
      [transactionId],
    );
    await client.query("DELETE FROM recovery_codes WHERE user_id = $1 AND used_at IS NULL", [userId]);
    for (const hash of recoveryCodeHashes) {
      await client.query("INSERT INTO recovery_codes (user_id, code_hash) VALUES ($1, $2)", [userId, hash]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const markTotpVerified = async (userId, transactionId, step) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE mfa_methods SET last_totp_step = $2, updated_at = NOW()
       WHERE user_id = $1 AND type = 'TOTP' AND enabled = TRUE
         AND (last_totp_step IS NULL OR last_totp_step < $2)
       RETURNING id`, [userId, step],
    );
    if (!updated.rowCount) {
      await client.query("ROLLBACK");
      return false;
    }
    await client.query(
      `UPDATE auth_transactions
       SET mfa_verified_at = NOW(), completed_factors = array_append(completed_factors, 'TOTP')
       WHERE id = $1`,
      [transactionId],
    );
    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const consumeRecoveryCode = async (userId, transactionId, codeHash) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const used = await client.query(
      `UPDATE recovery_codes SET used_at = NOW()
       WHERE id = (SELECT id FROM recovery_codes WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL FOR UPDATE)
       RETURNING id`, [userId, codeHash],
    );
    if (!used.rowCount) {
      await client.query("ROLLBACK");
      return false;
    }
    await client.query(
      `UPDATE auth_transactions SET mfa_verified_at = NOW(), completed_factors = array_append(completed_factors, 'RECOVERY_CODE')
       WHERE id = $1`, [transactionId],
    );
    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
