import pool from "../config/database.js";
import { listBlockedIps } from "./blocklistModel.js";
import { getActiveLockout } from "./accountLockoutModel.js";
import { getProfile } from "./userRiskProfileModel.js";
import { EVENT_TYPES } from "../utils/securityConstants.js";

const one = async (sql, params = []) => (await pool.query(sql, params)).rows;
const failureTypes = [
  EVENT_TYPES.LOGIN_FAILED,
  EVENT_TYPES.OTP_FAILED,
  EVENT_TYPES.WEBAUTHN_FAILED,
];

export const getStats = async (days) => {
  const win = `created_at >= NOW() - make_interval(days => $1)`;
  const [sev, types, trend, avg, locks, blocked, suspended, failed] = await Promise.all([
    one(`SELECT severity, COUNT(*)::int AS count FROM security_events WHERE ${win} GROUP BY severity`, [days]),
    one(`SELECT event_type, COUNT(*)::int AS count FROM security_events WHERE ${win}
         GROUP BY event_type ORDER BY count DESC LIMIT 10`, [days]),
    one(`SELECT to_char(d, 'YYYY-MM-DD') AS day, COUNT(se.id)::int AS total,
                COUNT(se.id) FILTER (WHERE se.severity IN ('HIGH','CRITICAL'))::int AS high_critical
         FROM generate_series((CURRENT_DATE - ($1::int - 1))::timestamp, CURRENT_DATE::timestamp, '1 day') d
         LEFT JOIN security_events se ON date_trunc('day', se.created_at)::timestamp = d
         GROUP BY d ORDER BY d`, [days]),
    one(`SELECT ROUND(AVG(risk_score))::int AS avg_risk FROM security_events
         WHERE risk_score IS NOT NULL AND ${win}`, [days]),
    one(`SELECT COUNT(*)::int AS n
         FROM (
           SELECT DISTINCT ON (user_id) user_id, event_type, metadata
           FROM security_events
           WHERE event_type IN ('ACCOUNT_LOCKED', 'ACCOUNT_UNLOCKED')
           ORDER BY user_id, created_at DESC
         ) latest
         WHERE latest.event_type = 'ACCOUNT_LOCKED'
           AND (latest.metadata->>'lockedUntil')::timestamptz > NOW()`),
    listBlockedIps(),
    one(`SELECT COUNT(*)::int AS n FROM users WHERE status = 'SUSPENDED'`),
    one(`SELECT COUNT(*)::int AS n FROM security_events
         WHERE event_type = ANY($2::text[]) AND ${win}`, [days, failureTypes]),
  ]);

  const bySeverity = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
  for (const row of sev) bySeverity[row.severity] = row.count;

  const activeBlockedIps = blocked.filter((entry) => (
    !entry.metadata?.expiresAt || new Date(entry.metadata.expiresAt) > new Date()
  ));
  return {
    windowDays: days,
    totalEvents: Object.values(bySeverity).reduce((a, b) => a + b, 0),
    bySeverity,
    topEventTypes: types,
    dailyTrend: trend,
    averageRiskScore: avg[0]?.avg_risk ?? null,
    activeLockouts: locks[0].n,
    blockedIps: activeBlockedIps.length,
    suspendedUsers: suspended[0].n,
    failedLogins: failed[0].n,
  };
};

export const getThreats = async () => {
  const [recent, topIps, blockedIps] = await Promise.all([
    one(`SELECT se.id, se.event_type, se.severity, se.description, se.ip_address, se.created_at,
                u.email AS user_email
         FROM security_events se LEFT JOIN users u ON u.id = se.user_id
         WHERE se.created_at >= NOW() - INTERVAL '24 hours'
           AND se.event_type = ANY($1::text[])
         ORDER BY se.created_at DESC LIMIT 20`,
      [[EVENT_TYPES.BRUTE_FORCE, EVENT_TYPES.CREDENTIAL_STUFFING, EVENT_TYPES.IMPOSSIBLE_TRAVEL,
        EVENT_TYPES.ACCOUNT_SUSPENDED, EVENT_TYPES.ACCESS_BLOCKED]]),
    one(`SELECT host(ip_address) AS ip, COUNT(*)::int AS failures,
                COUNT(DISTINCT COALESCE(metadata->>'email', user_id::text, id::text))::int AS accounts_targeted
         FROM security_events
         WHERE event_type = ANY($1::text[]) AND ip_address IS NOT NULL
           AND created_at >= NOW() - INTERVAL '24 hours'
         GROUP BY ip_address ORDER BY failures DESC LIMIT 5`, [failureTypes]),
    listBlockedIps(),
  ]);
  const activeLockouts = (await one(`SELECT DISTINCT ON (user_id)
      user_id, created_at, metadata->>'lockedUntil' AS locked_until
      FROM security_events
      WHERE event_type IN ('ACCOUNT_LOCKED', 'ACCOUNT_UNLOCKED')
      ORDER BY user_id, created_at DESC`)).filter((row) =>
    row.locked_until && new Date(row.locked_until) > new Date()
  );
  return { activeLockouts, blockedIps, recentThreats: recent, topFailingIps: topIps };
};

const riskLevel = (score) => (
  score == null ? "UNKNOWN" : score >= 81 ? "CRITICAL" : score >= 61 ? "HIGH" : score >= 31 ? "MEDIUM" : "LOW"
);

export const getUserRisk = async (userId) => {
  const user = (await one(`SELECT id, email, status FROM users WHERE id = $1`, [userId]))[0];
  if (!user) return null;
  const [profile, lockout, sev, recent] = await Promise.all([
    getProfile(userId),
    getActiveLockout(userId),
    one(`SELECT severity, COUNT(*)::int AS count FROM security_events
         WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '30 days' GROUP BY severity`, [userId]),
    one(`SELECT id, event_type, severity, description, risk_score, ip_address, created_at
         FROM security_events WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10`, [userId]),
  ]);
  const latest = recent.find((event) => event.risk_score != null)?.risk_score ?? null;
  const counts = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
  for (const row of sev) counts[row.severity] = row.count;
  return {
    user,
    riskScore: latest,
    riskLevel: riskLevel(latest),
    lockedUntil: lockout?.locked_until ?? null,
    baseline: profile ? {
      samples: profile.sample_count,
      knownIps: profile.baseline.ips.length,
      knownDevices: profile.baseline.devices.length,
      countries: profile.baseline.countries,
    } : null,
    eventsLast30Days: counts,
    recentEvents: recent,
  };
};
