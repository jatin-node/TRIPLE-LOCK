import pool from "../config/database.js";

export const createSession = async ({
  client = pool,
  userId,
  deviceId = null,
  tokenHash,
  expiresAt,
  ipAddress,
  userAgent,
  authTransactionId,
}) => {
  const result = await client.query(
    `INSERT INTO sessions
       (user_id, device_id, token_hash, expires_at, ip_address, user_agent, auth_transaction_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, expires_at`,
    [userId, deviceId, tokenHash, expiresAt, ipAddress, userAgent, authTransactionId]
  );

  return result.rows[0];
};

export const findActiveSession = async (tokenHash) => {
  const result = await pool.query(
    `SELECT s.id AS session_id, s.user_id, s.device_id, s.expires_at,
            u.name, u.email, u.role
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN devices d ON d.id = s.device_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
       AND (s.device_id IS NULL OR d.revoked_at IS NULL)
       AND u.status = 'ACTIVE'
     LIMIT 1`,
    [tokenHash]
  );

  return result.rows[0] || null;
};

export const revokeSession = async (tokenHash) => {
  await pool.query(
    `UPDATE sessions
     SET revoked_at = NOW()
     WHERE token_hash = $1 AND revoked_at IS NULL`,
    [tokenHash]
  );
};
