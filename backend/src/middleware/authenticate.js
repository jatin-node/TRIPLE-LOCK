import crypto from "node:crypto";
import pool from "../config/database.js";

export function readSessionToken(req) {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === "triple_lock_session") {
      try { return decodeURIComponent(value.join("=")); } catch { return ""; }
    }
  }
  return "";
}

export async function requireAuth(req, res, next) {
  try {
    const token = readSessionToken(req);
    if (!token) return res.status(401).json({ success: false, message: "Authentication required" });
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.status, s.id AS session_id, s.device_id
       FROM sessions s JOIN users u ON u.id=s.user_id
       WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>NOW() AND u.status='ACTIVE'`,
      [tokenHash]
    );
    if (!result.rowCount) return res.status(401).json({ success: false, message: "Session expired or invalid" });
    req.user = result.rows[0];
    req.sessionId = result.rows[0].session_id;
    req.deviceId = result.rows[0].device_id;
    await pool.query("UPDATE sessions SET last_seen_at=NOW() WHERE id=$1", [req.sessionId]);
    next();
  } catch (err) { next(err); }
}

export function requireSelfOrAdmin(param = "id") {
  return (req, res, next) => {
    if (req.user?.role === "ADMIN" || req.user?.id === req.params[param]) return next();
    return res.status(403).json({ success: false, message: "Forbidden" });
  };
}
