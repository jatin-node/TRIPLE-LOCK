import { createHmac, randomInt, randomBytes, createCipheriv, createDecipheriv, timingSafeEqual } from "node:crypto";
import {
  createOtpChallenge,
  getTotpMethod,
  invalidateActiveOtps,
  markTotpVerified,
  saveTotpSecret,
  verifyOtpChallenge,
  enableTotp,
  consumeRecoveryCode,
} from "../models/mfaModel.js";
import pool from "../config/database.js";

const createError = (message, statusCode) => Object.assign(new Error(message), { statusCode });

const getOtpPepper = () => {
  if (!process.env.MFA_OTP_PEPPER || process.env.MFA_OTP_PEPPER.length < 32) {
    throw createError("Email verification is not configured", 503);
  }
  return process.env.MFA_OTP_PEPPER;
};

const getEncryptionKey = () => {
  const value = process.env.TOTP_ENCRYPTION_KEY || "";
  const key = /^[0-9a-f]{64}$/i.test(value) ? Buffer.from(value, "hex") : Buffer.from(value, "base64");
  if (key.length !== 32) throw createError("Authenticator setup is not configured", 503);
  return key;
};

const hashOtp = (code) => createHmac("sha256", getOtpPepper()).update(code).digest("hex");

const protectSecret = (secret) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
};

const revealSecret = (value) => {
  const [iv, tag, ciphertext] = value.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", getEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
};

const base32Encode = (bytes) => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const byte of bytes) bits += byte.toString(2).padStart(8, "0");
  let output = "";
  for (let index = 0; index < bits.length; index += 5) {
    output += alphabet[parseInt(bits.slice(index, index + 5).padEnd(5, "0"), 2)];
  }
  return output;
};

const base32Decode = (value) => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = value.toUpperCase().replace(/=+$/g, "");
  let bits = "";
  for (const char of clean) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) throw createError("Invalid authenticator code", 401);
    bits += digit.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) bytes.push(parseInt(bits.slice(index, index + 8), 2));
  return Buffer.from(bytes);
};

const totpAt = (secret, counter) => {
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", secret).update(counterBytes).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, "0");
};

const matchingTotpStep = (secret, code, now = Date.now()) => {
  if (!/^\d{6}$/.test(code)) return null;
  const key = base32Decode(secret);
  const counter = Math.floor(now / 30_000);
  for (const window of [-1, 0, 1]) {
    const expected = Buffer.from(totpAt(key, counter + window));
    const supplied = Buffer.from(code);
    if (expected.length === supplied.length && timingSafeEqual(expected, supplied)) return counter + window;
  }
  return null;
};

const requireValidTransaction = async (transactionId, allowedPurposes) => {
  if (!transactionId || typeof transactionId !== "string") throw createError("Authentication transaction is required", 400);
  const result = await pool.query(
    `SELECT t.id, t.user_id, t.purpose, t.status, t.expires_at, t.password_verified_at,
            u.email, u.status AS user_status
     FROM auth_transactions t JOIN users u ON u.id = t.user_id WHERE t.id = $1`,
    [transactionId],
  );
  const tx = result.rows[0];
  if (!tx || tx.status !== "PENDING" || new Date(tx.expires_at) <= new Date() || tx.user_status !== "ACTIVE") {
    throw createError("Authentication transaction is invalid or expired", 401);
  }
  if (!allowedPurposes.includes(tx.purpose)) throw createError("This verification is not allowed for the transaction", 400);
  if (["LOGIN", "MFA_ENROLLMENT"].includes(tx.purpose) && !tx.password_verified_at) {
    throw createError("Complete password verification before using an additional factor", 401);
  }
  return tx;
};

const sendVerificationEmail = async (email, code) => {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MFA_EMAIL_FROM;
  if (!apiKey || !from) throw createError("Email delivery is not configured", 503);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Your TRIPLE-LOCK verification code",
      text: `Your verification code is ${code}. It expires in 10 minutes. If you did not request this code, ignore this email.`,
    }),
  });
  if (!response.ok) throw createError("Could not send the verification email. Please try again later.", 503);
};

export const sendEmailOtp = async (transactionId) => {
  const tx = await requireValidTransaction(transactionId, ["REGISTRATION", "LOGIN", "MFA_ENROLLMENT"]);
  if (tx.purpose === "LOGIN" || tx.purpose === "MFA_ENROLLMENT") {
    const enabled = await pool.query(
      `SELECT 1 FROM mfa_methods WHERE user_id = $1 AND type = 'EMAIL_OTP' AND enabled = TRUE`,
      [tx.user_id],
    );
    if (!enabled.rowCount && tx.purpose === "LOGIN") throw createError("Email OTP is not enabled for this account", 400);
  }

  const recent = await pool.query(
    `SELECT 1 FROM otp_challenges
     WHERE auth_transaction_id = $1 AND purpose = $2 AND consumed_at IS NULL
       AND created_at > NOW() - INTERVAL '60 seconds'`,
    [transactionId, tx.purpose],
  );
  if (recent.rowCount) throw createError("Please wait before requesting another code", 429);

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const codeHash = hashOtp(code);
  await invalidateActiveOtps(transactionId, tx.purpose);
  await createOtpChallenge({ transactionId, userId: tx.user_id, email: tx.email, purpose: tx.purpose, codeHash });
  try {
    await sendVerificationEmail(tx.email, code);
  } catch (error) {
    await invalidateActiveOtps(transactionId, tx.purpose);
    throw error;
  }
  return { expiresInSeconds: 600, destination: tx.email.replace(/^(.{1,2}).*(@.*)$/, "$1•••$2") };
};

export const verifyEmailOtp = async (transactionId, code) => {
  const tx = await requireValidTransaction(transactionId, ["REGISTRATION", "LOGIN", "MFA_ENROLLMENT"]);
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) throw createError("Enter the six-digit verification code", 400);
  const result = await verifyOtpChallenge({ transactionId, purpose: tx.purpose, codeHash: hashOtp(code) });
  if (!result.valid) {
    const messages = { expired: "The verification code has expired", locked: "Too many attempts. Request a new code", missing: "Request a verification code first", invalid: "The verification code is incorrect" };
    throw createError(messages[result.reason], result.reason === "locked" ? 429 : 401);
  }
  return { verified: true };
};

export const beginTotpEnrollment = async (transactionId) => {
  const tx = await requireValidTransaction(transactionId, ["MFA_ENROLLMENT"]);
  const secret = base32Encode(randomBytes(20));
  const encryptedSecret = protectSecret(secret);
  await saveTotpSecret(tx.user_id, encryptedSecret);
  const issuer = encodeURIComponent("TRIPLE-LOCK");
  const label = encodeURIComponent(`${issuer}:${tx.email}`);
  const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
  return { secret, otpauthUri: uri };
};

export const verifyTotp = async (transactionId, code, enrollment = false) => {
  const allowed = enrollment ? ["MFA_ENROLLMENT"] : ["LOGIN"];
  const tx = await requireValidTransaction(transactionId, allowed);
  const method = await getTotpMethod(tx.user_id);
  if (!method || (!enrollment && !method.enabled)) throw createError("Authenticator app is not enabled for this account", 400);
  const secret = revealSecret(method.encrypted_secret);
  const step = matchingTotpStep(secret, code);
  if (step === null) throw createError("The authenticator code is incorrect or expired", 401);
  let recoveryCodes;
  if (enrollment) {
    recoveryCodes = Array.from({ length: 8 }, () => randomBytes(5).toString("hex").toUpperCase());
    await enableTotp(tx.user_id, transactionId, recoveryCodes.map(hashOtp));
  }
  else {
    const consumed = await markTotpVerified(tx.user_id, transactionId, step);
    if (!consumed) throw createError("This authenticator code has already been used", 401);
  }
  return { verified: true, enabled: enrollment || method.enabled, ...(recoveryCodes ? { recoveryCodes } : {}) };
};

export const verifyRecoveryCode = async (transactionId, code) => {
  const tx = await requireValidTransaction(transactionId, ["LOGIN"]);
  if (typeof code !== "string" || !/^[A-Fa-f0-9]{10}$/.test(code.replace(/-/g, ""))) {
    throw createError("Enter a valid recovery code", 400);
  }
  const consumed = await consumeRecoveryCode(tx.user_id, transactionId, hashOtp(code.replace(/-/g, "").toUpperCase()));
  if (!consumed) throw createError("The recovery code is invalid or has already been used", 401);
  return { verified: true };
};
