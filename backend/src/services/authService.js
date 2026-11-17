import { createHash, randomBytes } from "node:crypto";
import { verify } from "@node-rs/argon2";
import pool from "../config/database.js";
import { findUserByEmail } from "../models/userModel.js";

const createError = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const hashToken = (token) => createHash("sha256").update(token).digest("hex");

const createSession = async (client, transaction, request) => {
  const token = randomBytes(32).toString("base64url");
  await client.query(
    `UPDATE auth_transactions SET status = 'COMPLETED', completed_at = NOW()
     WHERE id = $1 AND status = 'PENDING'`, [transaction.id],
  );
  await client.query(
    `INSERT INTO sessions (user_id, auth_transaction_id, token_hash, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '12 hours')`,
    [transaction.user_id, transaction.id, hashToken(token), request.ip || null, request.get("user-agent") || null],
  );
  return token;
};

export const login = async ({ email, password }, request) => {
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    throw createError("Email and password are required", 400);
  }
  const user = await findUserByEmail(email.trim().toLowerCase());
  const passwordValid = user ? await verify(user.password_hash, password).catch(() => false) : false;
  if (!user || !passwordValid || user.status !== "ACTIVE") {
    throw createError("Email or password is incorrect", 401);
  }
  if (!user.email_verified_at) {
    const verification = await pool.query(
      `INSERT INTO auth_transactions (user_id, purpose, status, password_verified_at, required_factors, ip_address, user_agent, expires_at)
       VALUES ($1, 'REGISTRATION', 'PENDING', NOW(), $2, $3, $4, NOW() + INTERVAL '10 minutes')
       RETURNING id`,
      [user.id, ["EMAIL_OTP"], request.ip || null, request.get("user-agent") || null],
    );
    return { requiresEmailVerification: true, authTransactionId: verification.rows[0].id };
  }

  const methods = await pool.query(
    "SELECT type FROM mfa_methods WHERE user_id = $1 AND enabled = TRUE",
    [user.id],
  );
  const deviceCredentials = await pool.query("SELECT 1 FROM webauthn_credentials WHERE user_id = $1 LIMIT 1", [user.id]);
  const hasMfa = methods.rowCount > 0 || deviceCredentials.rowCount > 0;
  const purpose = hasMfa ? "LOGIN" : "MFA_ENROLLMENT";
  const transaction = await pool.query(
    `INSERT INTO auth_transactions (user_id, purpose, status, password_verified_at, required_factors, ip_address, user_agent, expires_at)
     VALUES ($1, $2, 'PENDING', NOW(), $3, $4, $5, NOW() + INTERVAL '10 minutes')
     RETURNING id, user_id, required_factors`,
    [user.id, purpose, hasMfa ? ["MFA"] : ["MFA_SETUP"], request.ip || null, request.get("user-agent") || null],
  );
  const authTransaction = transaction.rows[0];
  if (hasMfa) {
    const availableFactors = methods.rows.map(({ type }) => type === "TOTP" ? "totp" : "email");
    if (deviceCredentials.rowCount) availableFactors.push("device");
    if (availableFactors.includes("totp")) {
      const recovery = await pool.query("SELECT 1 FROM recovery_codes WHERE user_id = $1 AND used_at IS NULL LIMIT 1", [user.id]);
      if (recovery.rowCount) availableFactors.push("recovery");
    }
    return { requiresMfa: true, authTransactionId: authTransaction.id, availableFactors };
  }
  return { requiresMfa: false, requiresMfaSetup: true, authTransactionId: authTransaction.id };
};

export const completeLogin = async (transactionId, request) => {
  if (typeof transactionId !== "string" || !transactionId) {
    throw createError("Authentication transaction is required", 400);
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `SELECT t.id, t.user_id, t.mfa_verified_at, t.required_factors, t.expires_at, u.status AS user_status
       FROM auth_transactions t JOIN users u ON u.id = t.user_id
       WHERE t.id = $1 AND t.purpose IN ('LOGIN', 'MFA_ENROLLMENT') AND t.status = 'PENDING'
       FOR UPDATE OF t`, [transactionId],
    );
    const transaction = result.rows[0];
    if (!transaction || new Date(transaction.expires_at) <= new Date() || transaction.user_status !== "ACTIVE") {
      throw createError("Authentication transaction is invalid or expired", 401);
    }
    if ((transaction.required_factors.includes("MFA") || transaction.required_factors.includes("MFA_SETUP") || transaction.required_factors.includes("WEBAUTHN")) && !transaction.mfa_verified_at) {
      throw createError("Complete multi-factor verification first", 401);
    }
    const sessionToken = await createSession(client, transaction, request);
    await client.query("COMMIT");
    return { sessionToken };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const logout = async (token) => {
  if (token) await pool.query("UPDATE sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL", [hashToken(token)]);
};

export const getSessionUser = async (token) => {
  if (!token) return null;
  const result = await pool.query(
    `SELECT u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW() AND u.status = 'ACTIVE'`,
    [hashToken(token)],
  );
  return result.rows[0] || null;
};
