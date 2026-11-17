import pool from "../config/database.js";

export const insertEvent = async (e) => {
  const result = await pool.query(
    `INSERT INTO security_events
       (user_id, device_id, auth_transaction_id, event_type, severity,
        description, ip_address, user_agent, risk_score, metadata)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING *`,
    [
      e.userId ?? null,
      e.deviceId ?? null,
      e.authTransactionId ?? null,
      e.eventType,
      e.severity,
      e.description ?? null,
      e.ip ?? null,
      e.userAgent ?? null,
      e.riskScore ?? null,
      e.metadata ? JSON.stringify(e.metadata) : null,
    ]
  );
  return result.rows[0];
};

export const findEventById = async (id) => {
  const result = await pool.query(
    `SELECT se.*, u.email AS user_email
     FROM security_events se
     LEFT JOIN users u ON u.id = se.user_id
     WHERE se.id = $1`,
    [id]
  );
  return result.rows[0] || null;
};

// Filters: userId, severity, eventType, ip, from, to. Pagination: limit, offset.
export const listEvents = async ({
  userId, severity, eventType, ip, from, to, limit = 50, offset = 0,
} = {}) => {
  const where = [];
  const params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replace("?", `$${params.length}`)); };

  if (userId) add("se.user_id = ?", userId);
  if (severity) add("se.severity = ?", severity);
  if (eventType) add("se.event_type = ?", eventType);
  if (ip) add("se.ip_address = ?::inet", ip);
  if (from) add("se.created_at >= ?", from);
  if (to) add("se.created_at <= ?", to);

  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
  const safeOffset = Math.max(parseInt(offset, 10) || 0, 0);

  const [rows, count] = await Promise.all([
    pool.query(
      `SELECT se.*, u.email AS user_email
       FROM security_events se
       LEFT JOIN users u ON u.id = se.user_id
       ${clause}
       ORDER BY se.created_at DESC
       LIMIT ${safeLimit} OFFSET ${safeOffset}`,
      params
    ),
    pool.query(`SELECT COUNT(*)::int AS total FROM security_events se ${clause}`, params),
  ]);

  return { events: rows.rows, total: count.rows[0].total, limit: safeLimit, offset: safeOffset };
};

// Count events of the given types for a user in the last N minutes.
export const countRecentEvents = async (userId, eventTypes, minutes) => {
  if (!userId) return 0;
  const r = await pool.query(
    `SELECT COUNT(*)::int AS n FROM security_events
     WHERE user_id = $1 AND event_type = ANY($2::text[])
       AND created_at >= NOW() - make_interval(mins => $3)`,
    [userId, eventTypes, minutes]
  );
  return r.rows[0].n;
};
