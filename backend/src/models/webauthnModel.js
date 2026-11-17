import pool from "../config/database.js";

export const withTransaction = async (operation) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const createChallenge = async ({
  userId,
  purpose,
  challenge,
  expiresAt,
}) =>
  withTransaction(async (client) => {
    const authPurpose = purpose === "AUTHENTICATION" ? "LOGIN" : purpose;
    const transactionResult = await client.query(
      `INSERT INTO auth_transactions
         (user_id, purpose, status, required_factors, expires_at)
       VALUES ($1, $2, 'PENDING', ARRAY['WEBAUTHN'], $3)
       RETURNING id`,
      [userId, authPurpose, expiresAt]
    );
    const authTransactionId = transactionResult.rows[0].id;

    await client.query(
      `INSERT INTO webauthn_challenges
         (auth_transaction_id, user_id, challenge, purpose, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [authTransactionId, userId, challenge, purpose, expiresAt]
    );

    return authTransactionId;
  });

export const createPasswordLoginTransaction = async ({
  userId,
  expiresAt,
  ipAddress,
  userAgent,
  client = pool,
}) => {
  const result = await client.query(
    `INSERT INTO auth_transactions
       (user_id, purpose, status, password_verified_at, required_factors,
        expires_at, ip_address, user_agent)
     VALUES ($1, 'LOGIN', 'PENDING', NOW(), ARRAY['PASSWORD', 'WEBAUTHN'], $2, $3, $4)
     RETURNING id, expires_at`,
    [userId, expiresAt, ipAddress, userAgent]
  );
  return result.rows[0];
};

export const getPendingPasswordLogin = async (transactionId) => {
  const result = await pool.query(
    `SELECT auth_tx.id, auth_tx.user_id, auth_tx.expires_at,
            u.name, u.email, u.role
     FROM auth_transactions auth_tx
     JOIN users u ON u.id = auth_tx.user_id
     WHERE auth_tx.id = $1
       AND auth_tx.purpose = 'LOGIN'
       AND auth_tx.status = 'PENDING'
       AND auth_tx.password_verified_at IS NOT NULL
       AND auth_tx.expires_at > NOW()
       AND u.status = 'ACTIVE'
     LIMIT 1`,
    [transactionId]
  );
  return result.rows[0] || null;
};

export const failPendingPasswordLogin = async (transactionId) => {
  await pool.query(
    `UPDATE auth_transactions
     SET status = 'FAILED'
     WHERE id = $1 AND purpose = 'LOGIN' AND status = 'PENDING'
       AND password_verified_at IS NOT NULL`,
    [transactionId]
  );
};

export const createChallengeForTransaction = async ({
  authTransactionId,
  userId,
  purpose,
  challenge,
  expiresAt,
}) => {
  const result = await pool.query(
    `INSERT INTO webauthn_challenges
       (auth_transaction_id, user_id, challenge, purpose, expires_at)
     SELECT id, $2, $3, $4, $5
     FROM auth_transactions
     WHERE id = $1 AND user_id = $2 AND purpose = 'LOGIN'
       AND status = 'PENDING' AND expires_at > NOW()
     RETURNING id`,
    [authTransactionId, userId, challenge, purpose, expiresAt]
  );
  if (!result.rows[0]) {
    throw Object.assign(new Error("Your sign-in attempt has expired. Please sign in again."), {
      statusCode: 401,
    });
  }
};

export const getUserCredentials = async (userId, client = pool) => {
  const result = await client.query(
    `SELECT credential_id, transports
     FROM webauthn_credentials
     WHERE user_id = $1
       AND (device_id IS NULL OR EXISTS (
         SELECT 1 FROM devices d
         WHERE d.id = webauthn_credentials.device_id
           AND d.revoked_at IS NULL
       ))`,
    [userId]
  );
  return result.rows;
};

export const getCredentialById = async (credentialId, client = pool) => {
  const result = await client.query(
    `SELECT c.credential_id, c.public_key, c.sign_count, c.transports,
            c.device_type, c.backed_up, c.user_id, c.device_id,
            u.status AS user_status, u.name, u.email
     FROM webauthn_credentials c
     JOIN users u ON u.id = c.user_id
     LEFT JOIN devices d ON d.id = c.device_id
     WHERE c.credential_id = $1
       AND u.status = 'ACTIVE'
       AND (c.device_id IS NULL OR d.revoked_at IS NULL)
     LIMIT 1`,
    [credentialId]
  );
  return result.rows[0] || null;
};

export const getPendingChallenge = async (
  client,
  { challenge, userId, purpose }
) => {
  const result = await client.query(
    `SELECT wc.id, wc.auth_transaction_id, wc.user_id,
            wc.challenge, wc.expires_at
     FROM webauthn_challenges wc
     JOIN auth_transactions auth_tx ON auth_tx.id = wc.auth_transaction_id
     WHERE wc.challenge = $1
       AND wc.purpose = $2
       AND wc.consumed_at IS NULL
       AND wc.expires_at > NOW()
       AND auth_tx.status = 'PENDING'
       AND auth_tx.expires_at > NOW()
       AND ($3::uuid IS NULL OR wc.user_id = $3)
     FOR UPDATE OF wc, auth_tx`,
    [challenge, purpose, userId || null]
  );
  return result.rows[0] || null;
};

export const completeChallenge = async (client, challengeId) => {
  await client.query(
    `UPDATE webauthn_challenges
     SET consumed_at = NOW()
     WHERE id = $1 AND consumed_at IS NULL`,
    [challengeId]
  );
};

export const completeAuthenticationTransaction = async (
  client,
  authTransactionId,
  userId,
  deviceId
) => {
  await client.query(
    `UPDATE auth_transactions
     SET user_id = $2,
         device_id = $3,
         status = 'COMPLETED',
         webauthn_verified_at = NOW(),
         completed_factors = CASE
           WHEN password_verified_at IS NULL THEN ARRAY['WEBAUTHN']
           ELSE ARRAY['PASSWORD', 'WEBAUTHN']
         END,
         completed_at = NOW()
     WHERE id = $1 AND status = 'PENDING'`,
    [authTransactionId, userId, deviceId]
  );
};

export const completeRegistrationTransaction = async (
  client,
  authTransactionId,
  userId,
  deviceId
) => {
  await client.query(
    `UPDATE auth_transactions
     SET device_id = $3,
         status = 'COMPLETED',
         webauthn_verified_at = NOW(),
         completed_factors = CASE
           WHEN password_verified_at IS NULL THEN ARRAY['WEBAUTHN']
           ELSE ARRAY['PASSWORD', 'WEBAUTHN']
         END,
         completed_at = NOW()
     WHERE id = $1 AND user_id = $2 AND status = 'PENDING'`,
    [authTransactionId, userId, deviceId]
  );
};

export const failWebAuthnTransaction = async (client, authTransactionId) => {
  await client.query(
    `UPDATE auth_transactions
     SET status = 'FAILED'
     WHERE id = $1 AND status = 'PENDING'`,
    [authTransactionId]
  );
};

export const saveCredential = async (
  client,
  {
    userId,
    deviceName,
    deviceType,
    platform,
    ipAddress,
    credentialId,
    publicKey,
    signCount,
    transports,
    credentialDeviceType,
    backedUp,
  }
) => {
  const deviceResult = await client.query(
    `INSERT INTO devices
       (user_id, device_name, device_type, platform, last_ip, last_seen_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     RETURNING id, device_name, device_type, platform, created_at, last_seen_at`,
    [userId, deviceName, deviceType, platform, ipAddress]
  );
  const device = deviceResult.rows[0];

  await client.query(
    `INSERT INTO webauthn_credentials
       (user_id, device_id, credential_id, public_key, sign_count,
        transports, device_type, backed_up)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      userId,
      device.id,
      credentialId,
      Buffer.from(publicKey),
      String(signCount),
      transports,
      credentialDeviceType,
      backedUp,
    ]
  );

  return device;
};

export const updateCredentialUse = async (
  client,
  { credentialId, signCount, userId }
) => {
  const result = await client.query(
    `UPDATE webauthn_credentials
     SET sign_count = $2, last_used_at = NOW()
     WHERE credential_id = $1 AND user_id = $3
       AND (device_id IS NULL OR EXISTS (
         SELECT 1 FROM devices d
         WHERE d.id = webauthn_credentials.device_id
           AND d.revoked_at IS NULL
       ))
     RETURNING device_id`,
    [credentialId, String(signCount), userId]
  );
  const deviceId = result.rows[0]?.device_id;
  if (!result.rows[0]) return false;
  if (deviceId) {
    await client.query(
      `UPDATE devices SET last_seen_at = NOW() WHERE id = $1`,
      [deviceId]
    );
  }
  return true;
};

export const listDevices = async (userId, client = pool) => {
  const result = await client.query(
    `SELECT d.id, d.device_name, d.device_type, d.platform,
            d.last_seen_at, d.trusted_at, d.created_at,
            c.device_type AS credential_type,
            c.backed_up
     FROM devices d
     JOIN webauthn_credentials c ON c.device_id = d.id
     WHERE d.user_id = $1 AND d.revoked_at IS NULL
     ORDER BY d.created_at DESC`,
    [userId]
  );
  return result.rows;
};

export const revokeDevice = async (userId, deviceId, transactionRunner = withTransaction) =>
  transactionRunner(async (client) => {
    const result = await client.query(
      `UPDATE devices
       SET revoked_at = NOW()
       WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
       RETURNING id`,
      [deviceId, userId]
    );
    if (!result.rows[0]) return false;

    await client.query(
      `UPDATE sessions
       SET revoked_at = NOW()
       WHERE device_id = $1 AND revoked_at IS NULL`,
      [deviceId]
    );

    await client.query(
      `DELETE FROM webauthn_credentials
       WHERE device_id = $1 AND user_id = $2`,
      [deviceId, userId]
    );
    return true;
  });
