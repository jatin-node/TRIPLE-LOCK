import pool from "../config/database.js";

export const isIpBlocked = async (ip) => {
  const result = await pool.query(
    `SELECT 1
     FROM (
       SELECT DISTINCT ON (ip_address) event_type, metadata
       FROM security_events
       WHERE ip_address = $1::inet
         AND event_type IN ('IP_BLOCKED', 'IP_UNBLOCKED')
       ORDER BY ip_address, created_at DESC
     ) latest
     WHERE event_type = 'IP_BLOCKED'
       AND (metadata->>'expiresAt' IS NULL
            OR (metadata->>'expiresAt')::timestamptz > NOW())`,
    [ip]
  );
  return result.rowCount > 0;
};

export const blockIp = async ({
  ip, reason, source = "AUTO", createdBy = null, minutes = null,
}) => {
  const result = await pool.query(
    `INSERT INTO security_events
       (user_id, event_type, severity, description, ip_address, metadata)
     VALUES ($1, 'IP_BLOCKED', 'HIGH', $2, $3::inet, $4::jsonb)
     RETURNING *`,
    [
      createdBy,
      reason ?? `${source} IP block`,
      ip,
      JSON.stringify({
        source,
        expiresAt: minutes == null ? null : new Date(Date.now() + minutes * 60_000).toISOString(),
      }),
    ]
  );
  return result.rows[0];
};

export const unblockById = async (id) => {
  const result = await pool.query(
    `UPDATE security_events
     SET event_type = 'IP_UNBLOCKED'
     WHERE id = $1 AND event_type = 'IP_BLOCKED'
     RETURNING *`,
    [id]
  );
  return result.rows[0] || null;
};

export const listBlockedIps = async () => {
  const result = await pool.query(
    `SELECT * FROM security_events
     WHERE event_type = 'IP_BLOCKED'
       AND (metadata->>'expiresAt' IS NULL
            OR (metadata->>'expiresAt')::timestamptz > NOW())
     ORDER BY created_at DESC`
  );
  return result.rows;
};
