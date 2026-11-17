import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import pool from "../config/database.js";

const createError = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const getRelyingParty = () => {
  const origin = process.env.WEBAUTHN_ORIGIN || process.env.FRONTEND_URL || "http://127.0.0.1:5173";
  const url = new URL(origin);
  return { origin: url.origin, rpID: url.hostname, rpName: "TRIPLE-LOCK" };
};

const getTransaction = async (transactionId, purposes, requirePassword = true) => {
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
  if (!purposes.includes(tx.purpose)) throw createError("This device verification is not allowed", 400);
  if (requirePassword && ["LOGIN", "MFA_ENROLLMENT"].includes(tx.purpose) && !tx.password_verified_at) {
    throw createError("Complete password verification first", 401);
  }
  return tx;
};

const storeChallenge = async (tx, challenge, purpose) => {
  await pool.query(
    `INSERT INTO webauthn_challenges (auth_transaction_id, user_id, challenge, purpose, expires_at)
     VALUES ($1, $2, $3, $4, NOW() + INTERVAL '5 minutes')`,
    [tx.id, tx.user_id, challenge, purpose],
  );
};

const consumeChallenge = async (transactionId, purpose) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `SELECT id, challenge FROM webauthn_challenges
       WHERE auth_transaction_id = $1 AND purpose = $2 AND consumed_at IS NULL AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [transactionId, purpose],
    );
    if (!result.rowCount) throw createError("Device verification expired. Please try again.", 401);
    await client.query("UPDATE webauthn_challenges SET consumed_at = NOW() WHERE id = $1", [result.rows[0].id]);
    await client.query("COMMIT");
    return result.rows[0].challenge;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const createDeviceRegistrationOptions = async (transactionId) => {
  const tx = await getTransaction(transactionId, ["MFA_ENROLLMENT"]);
  const existing = await pool.query("SELECT credential_id FROM webauthn_credentials WHERE user_id = $1", [tx.user_id]);
  const { rpID, rpName } = getRelyingParty();
  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userID: Buffer.from(tx.user_id),
    userName: tx.email,
    userDisplayName: tx.email,
    attestationType: "none",
    excludeCredentials: existing.rows.map(({ credential_id }) => ({ id: credential_id })),
    authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
    supportedAlgorithmIDs: [-7, -257],
  });
  await storeChallenge(tx, options.challenge, "REGISTRATION");
  return options;
};

export const verifyDeviceRegistration = async (transactionId, response) => {
  const tx = await getTransaction(transactionId, ["MFA_ENROLLMENT"]);
  const expectedChallenge = await consumeChallenge(transactionId, "REGISTRATION");
  const { origin, rpID } = getRelyingParty();
  const verification = await verifyRegistrationResponse({
    response,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  });
  if (!verification.verified || !verification.registrationInfo) throw createError("Device verification could not be confirmed", 401);
  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  await pool.query(
    `INSERT INTO webauthn_credentials
       (user_id, credential_id, public_key, sign_count, transports, device_type, backed_up)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (credential_id) DO NOTHING`,
    [tx.user_id, credential.id, Buffer.from(credential.publicKey), credential.counter, credential.transports || [], credentialDeviceType, credentialBackedUp],
  );
  await pool.query(
    `UPDATE auth_transactions SET webauthn_verified_at = NOW(), mfa_verified_at = NOW(),
       completed_factors = array_append(completed_factors, 'WEBAUTHN') WHERE id = $1`,
    [transactionId],
  );
  return { verified: true };
};

export const createDeviceAuthenticationOptions = async (transactionId) => {
  const tx = await getTransaction(transactionId, ["LOGIN"], false);
  const credentials = await pool.query(
    "SELECT credential_id, transports FROM webauthn_credentials WHERE user_id = $1",
    [tx.user_id],
  );
  if (!credentials.rowCount) throw createError("No device passkey is registered for this account", 400);
  const { rpID } = getRelyingParty();
  const options = await generateAuthenticationOptions({
    rpID,
    allowCredentials: credentials.rows.map(({ credential_id, transports }) => ({ id: credential_id, transports })),
    userVerification: "required",
  });
  await storeChallenge(tx, options.challenge, "AUTHENTICATION");
  return options;
};

export const createPasswordlessDeviceOptions = async (email, request) => {
  if (typeof email !== "string" || !email.trim()) throw createError("Enter your email address first", 400);
  const user = await pool.query(
    `SELECT id, email FROM users WHERE LOWER(email) = LOWER($1) AND status = 'ACTIVE' AND email_verified_at IS NOT NULL`,
    [email.trim()],
  );
  if (!user.rowCount) throw createError("Device sign-in could not be started for this account", 401);
  const credentials = await pool.query("SELECT 1 FROM webauthn_credentials WHERE user_id = $1 LIMIT 1", [user.rows[0].id]);
  if (!credentials.rowCount) throw createError("Device sign-in could not be started for this account", 401);
  const transaction = await pool.query(
    `INSERT INTO auth_transactions (user_id, purpose, status, required_factors, ip_address, user_agent, expires_at)
     VALUES ($1, 'LOGIN', 'PENDING', ARRAY['WEBAUTHN'], $2, $3, NOW() + INTERVAL '5 minutes')
     RETURNING id`,
    [user.rows[0].id, request.ip || null, request.get("user-agent") || null],
  );
  const authTransactionId = transaction.rows[0].id;
  const options = await createDeviceAuthenticationOptions(authTransactionId);
  return { authTransactionId, options };
};

export const verifyDeviceAuthentication = async (transactionId, response) => {
  const tx = await getTransaction(transactionId, ["LOGIN"], false);
  const expectedChallenge = await consumeChallenge(transactionId, "AUTHENTICATION");
  const result = await pool.query(
    `SELECT credential_id, public_key, sign_count, transports
     FROM webauthn_credentials WHERE user_id = $1 AND credential_id = $2`,
    [tx.user_id, response?.id],
  );
  const stored = result.rows[0];
  if (!stored) throw createError("This device is not registered for the account", 401);
  const { origin, rpID } = getRelyingParty();
  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
    credential: {
      id: stored.credential_id,
      publicKey: stored.public_key,
      counter: Number(stored.sign_count),
      transports: stored.transports,
    },
  });
  if (!verification.verified) throw createError("Device verification could not be confirmed", 401);
  await pool.query("UPDATE webauthn_credentials SET sign_count = $1, last_used_at = NOW() WHERE credential_id = $2", [verification.authenticationInfo.newCounter, stored.credential_id]);
  await pool.query(
    `UPDATE auth_transactions SET webauthn_verified_at = NOW(), mfa_verified_at = NOW(),
       completed_factors = array_append(completed_factors, 'WEBAUTHN') WHERE id = $1`,
    [transactionId],
  );
  return { verified: true };
};
