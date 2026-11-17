import pool from "../config/database.js";

export const lockUser = async ({ userId, reason, minutes }) => {
  const r = await pool.query(
    `INSERT INTO security_events
       (user_id, event_type, severity, description, metadata)
     VALUES ($1, 'ACCOUNT_LOCKED', 'HIGH', $2, $3::jsonb)
     RETURNING *`,
    [
      userId,
      reason ?? "Account temporarily locked",
      JSON.stringify({ lockedUntil: new Date(Date.now() + minutes * 60_000).toISOString() }),
    ]
  );
  return r.rows[0];
};

export const getActiveLockout = async (userId) => {
  const r = await pool.query(
    `SELECT created_at, metadata->>'lockedUntil' AS locked_until
     FROM security_events
     WHERE user_id = $1
       AND event_type IN ('ACCOUNT_LOCKED', 'ACCOUNT_UNLOCKED')
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId]
  );
  const lock = r.rows[0];
  if (!lock || !lock.locked_until || new Date(lock.locked_until) <= new Date()) return null;
  return lock;
};

export const releaseLockouts = async (userId, releasedBy = null) => {
  const r = await pool.query(
    `INSERT INTO security_events
       (user_id, event_type, severity, description, metadata)
     SELECT $1, 'ACCOUNT_UNLOCKED', 'LOW', 'Account lockout released', $3::jsonb
     WHERE EXISTS (
       SELECT 1
       FROM (
         SELECT event_type, metadata
         FROM security_events
         WHERE user_id = $1
           AND event_type IN ('ACCOUNT_LOCKED', 'ACCOUNT_UNLOCKED')
         ORDER BY created_at DESC
         LIMIT 1
       ) latest
       WHERE latest.event_type = 'ACCOUNT_LOCKED'
         AND (latest.metadata->>'lockedUntil')::timestamptz > NOW()
     )
     RETURNING id`,
    [userId, releasedBy, JSON.stringify({ releasedBy })]
  );
  return r.rowCount;
};

export const getUserStatus = async (userId) => {
  const r = await pool.query(`SELECT status FROM users WHERE id = $1`, [userId]);
  return r.rows[0]?.status || null;
};

export const setUserStatus = async (userId, status) => {
  const r = await pool.query(`UPDATE users SET status = $2 WHERE id = $1 RETURNING id, status`, [userId, status]);
  return r.rows[0] || null;
};
