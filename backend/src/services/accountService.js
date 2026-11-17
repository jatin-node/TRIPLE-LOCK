import crypto from "node:crypto";
import { hash, verify, Algorithm } from "@node-rs/argon2";
import pool from "../config/database.js";
import { fail } from "../utils/http.js";

const argonOptions = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };
const tokenHash = (s) => crypto.createHash("sha256").update(s).digest("hex");

export async function updateProfile(userId, {name}) {
  if (typeof name !== "string" || !name.trim()) throw fail("A valid name is required");
  if (name.trim().length > 100) throw fail("Name must be at most 100 characters");
  const r = await pool.query("UPDATE users SET name=$1 WHERE id=$2 RETURNING id,name,email,role,status,email_verified_at,created_at,updated_at",[name.trim(),userId]);
  return r.rows[0];
}
export async function changePassword(userId, currentPassword, newPassword) {
  if (!currentPassword || typeof newPassword !== "string" || newPassword.length < 12) throw fail("Current password and a new password of at least 12 characters are required");
  const r=await pool.query("SELECT password_hash FROM users WHERE id=$1",[userId]);
  if (!r.rowCount || !(await verify(r.rows[0].password_hash,currentPassword))) throw fail("Current password is incorrect", 400);
  const next=await hash(newPassword,argonOptions);
  await pool.query("UPDATE users SET password_hash=$1 WHERE id=$2",[next,userId]);
  await pool.query("UPDATE sessions SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL",[userId]);
}
export async function requestPasswordReset(email) {
  const normalized=String(email||"").trim().toLowerCase();
  if (!normalized) throw fail("Email is required");
  const user=await pool.query("SELECT id,email FROM users WHERE LOWER(email)=LOWER($1) AND status='ACTIVE'",[normalized]);
  // Always return a generic response to avoid account enumeration.
  if (!user.rowCount) return null;
  const raw=crypto.randomBytes(32).toString("base64url");
  const digest=tokenHash(raw);
  const tx=await pool.query("INSERT INTO auth_transactions(user_id,purpose,status,required_factors,expires_at) VALUES($1,'PASSWORD_RESET','PENDING',ARRAY['RESET_TOKEN'],NOW()+INTERVAL '20 minutes') RETURNING id",[user.rows[0].id]);
  await pool.query("INSERT INTO password_reset_tokens(auth_transaction_id,user_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '20 minutes')",[tx.rows[0].id,user.rows[0].id,digest]);
  return { resetToken: raw, authTransactionId: tx.rows[0].id, email: user.rows[0].email };
}
export async function resetPassword(authTransactionId, resetToken, newPassword) {
  if (!authTransactionId || !resetToken || typeof newPassword !== "string" || newPassword.length < 12) throw fail("Transaction, reset token and a password of at least 12 characters are required");
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const tx=await client.query("SELECT id,user_id FROM auth_transactions WHERE id=$1 AND purpose='PASSWORD_RESET' AND status='PENDING' AND expires_at>NOW() FOR UPDATE",[authTransactionId]);
    if (!tx.rowCount) throw fail("Reset request is invalid or expired",400);
    const digest=tokenHash(resetToken);
    const code=await client.query("SELECT id FROM password_reset_tokens WHERE auth_transaction_id=$1 AND user_id=$2 AND token_hash=$3 AND used_at IS NULL AND expires_at>NOW() FOR UPDATE",[authTransactionId,tx.rows[0].user_id,digest]);
    if (!code.rowCount) throw fail("Reset token is invalid",400);
    const next=await hash(newPassword,argonOptions);
    await client.query("UPDATE users SET password_hash=$1 WHERE id=$2",[next,tx.rows[0].user_id]);
    await client.query("UPDATE password_reset_tokens SET used_at=NOW() WHERE id=$1",[code.rows[0].id]);
    await client.query("UPDATE auth_transactions SET status='COMPLETED',completed_at=NOW() WHERE id=$1",[authTransactionId]);
    await client.query("UPDATE sessions SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL",[tx.rows[0].user_id]);
    await client.query("COMMIT");
  } catch(e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
}
export async function deleteAccount(userId, password) {
  const r=await pool.query("SELECT password_hash FROM users WHERE id=$1",[userId]);
  if (!r.rowCount || !password || !(await verify(r.rows[0].password_hash,password))) throw fail("Password confirmation failed",403);
  await pool.query("DELETE FROM users WHERE id=$1",[userId]);
}
export async function logoutAll(userId) {
  await pool.query("UPDATE sessions SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL",[userId]);
}
