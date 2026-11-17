import pool from "../config/database.js";

// Login attempts are represented by auth_transactions in the existing schema.
// The login flow must create/update that transaction; this helper only records
// a compatible attempt when an existing transaction id is available.
export const recordAttempt = async ({ authTransactionId, success }) => {
  if (!authTransactionId) return null;
  const result = await pool.query(
    `UPDATE auth_transactions
     SET status = $2, completed_at = CASE WHEN $2 = 'COMPLETED' THEN NOW() ELSE NULL END
     WHERE id = $1 AND purpose = 'LOGIN'
     RETURNING *`,
    [authTransactionId, success ? "COMPLETED" : "FAILED"]
  );
  return result.rows[0] || null;
};

export const countFailuresByEmail = async (email, minutes) => {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS n
     FROM security_events se
     LEFT JOIN users u ON u.id = se.user_id
     WHERE se.event_type IN ('LOGIN_FAILED', 'OTP_FAILED', 'WEBAUTHN_FAILED')
       AND (LOWER(se.metadata->>'email') = LOWER($1) OR LOWER(u.email) = LOWER($1))
       AND se.created_at >= NOW() - make_interval(mins => $2)`,
    [email, minutes]
  );
  return result.rows[0].n;
};

export const countFailuresByIp = async (ip, minutes) => {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS n FROM security_events
     WHERE event_type IN ('LOGIN_FAILED', 'OTP_FAILED', 'WEBAUTHN_FAILED')
       AND ip_address = $1::inet
       AND created_at >= NOW() - make_interval(mins => $2)`,
    [ip, minutes]
  );
  return result.rows[0].n;
};

export const countDistinctEmailsFailedByIp = async (ip, minutes) => {
  const result = await pool.query(
    `SELECT COUNT(DISTINCT COALESCE(metadata->>'email', user_id::text, id::text))::int AS n
     FROM security_events
     WHERE event_type IN ('LOGIN_FAILED', 'OTP_FAILED', 'WEBAUTHN_FAILED')
       AND ip_address = $1::inet
       AND created_at >= NOW() - make_interval(mins => $2)`,
    [ip, minutes]
  );
  return result.rows[0].n;
};
