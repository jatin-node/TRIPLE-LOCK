import net from "node:net";
import { listEvents, findEventById } from "../models/securityEventModel.js";
import { getStats, getThreats, getUserRisk } from "../models/securityStatsModel.js";
import { blockIp, unblockById, listBlockedIps } from "../models/blocklistModel.js";
import { getUserStatus } from "../models/accountLockoutModel.js";
import { unlockUser } from "../services/security/responseActions.js";
import { logSecurityEvent } from "../services/security/eventLogger.js";
import { normalizeIp } from "../utils/ip.js";
import { EVENT_TYPES, SEVERITY } from "../utils/securityConstants.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEVERITIES = new Set(Object.values(SEVERITY));
const TYPES = new Set(Object.values(EVENT_TYPES));

const ok = (res, data, message = "Success", status = 200) => res.status(status).json({ success: true, message, data });
const bad = (res, message, status = 422) => res.status(status).json({ success: false, message });
const validDate = (v) => !Number.isNaN(Date.parse(v));
const intIn = (v, min, max) => /^\d+$/.test(String(v)) && +v >= min && +v <= max;

export const getEvents = async (req, res) => {
  const { userId, severity, eventType, ip, from, to, limit, offset } = req.query;
  if (userId && !UUID.test(userId)) return bad(res, "Invalid userId");
  if (severity && !SEVERITIES.has(severity)) return bad(res, "Invalid severity");
  if (eventType && !TYPES.has(eventType)) return bad(res, "Invalid eventType");
  if (ip && !net.isIP(normalizeIp(ip))) return bad(res, "Invalid ip");
  if ((from && !validDate(from)) || (to && !validDate(to))) return bad(res, "Invalid date range");
  if (limit !== undefined && !intIn(limit, 1, 200)) return bad(res, "limit must be 1-200");
  if (offset !== undefined && !intIn(offset, 0, 1_000_000)) return bad(res, "offset must be >= 0");
  const data = await listEvents({ userId, severity, eventType, ip: ip && normalizeIp(ip), from, to, limit, offset });
  return ok(res, data);
};

export const getEvent = async (req, res) => {
  if (!UUID.test(req.params.id)) return bad(res, "Invalid event id");
  const event = await findEventById(req.params.id);
  return event ? ok(res, event) : bad(res, "Event not found", 404);
};

export const getStatsSummary = async (req, res) => {
  const days = req.query.days ?? "7";
  if (!intIn(days, 1, 90)) return bad(res, "days must be 1-90");
  return ok(res, await getStats(+days));
};

export const getThreatOverview = async (req, res) => ok(res, await getThreats());

export const getUserRiskSummary = async (req, res) => {
  if (!UUID.test(req.params.id)) return bad(res, "Invalid user id");
  const data = await getUserRisk(req.params.id);
  return data ? ok(res, data) : bad(res, "User not found", 404);
};

export const unlockUserAccount = async (req, res) => {
  if (!UUID.test(req.params.id)) return bad(res, "Invalid user id");
  if (!(await getUserStatus(req.params.id))) return bad(res, "User not found", 404);
  return ok(res, await unlockUser(req.params.id, req.user?.id ?? null), "Account unlocked");
};

export const listBlocklist = async (req, res) => ok(res, await listBlockedIps());

export const addToBlocklist = async (req, res) => {
  const { ip, reason, minutes } = req.body || {};
  const clean = normalizeIp(ip);
  if (!clean || !net.isIP(clean)) return bad(res, "A valid ip is required");
  if (minutes !== undefined && minutes !== null && !intIn(minutes, 1, 525600)) return bad(res, "minutes must be 1-525600 (omit for permanent)");
  if (reason !== undefined && (typeof reason !== "string" || reason.length > 500)) return bad(res, "reason must be text up to 500 characters");
  if (clean === normalizeIp(req.ip)) return bad(res, "You cannot block your own IP address");

  const entry = await blockIp({ ip: clean, reason: reason || "Blocked by administrator", source: "ADMIN",
    createdBy: req.user?.id ?? null, minutes: minutes ?? null });
  await logSecurityEvent({ eventType: EVENT_TYPES.IP_BLOCKED, severity: SEVERITY.MEDIUM,
    description: `IP blocked by administrator${minutes ? ` for ${minutes} min` : " permanently"}`, ip: clean,
    metadata: { adminId: req.user?.id ?? null, reason } });
  return ok(res, entry, "IP blocked", 201);
};

export const removeFromBlocklist = async (req, res) => {
  if (!UUID.test(req.params.id)) return bad(res, "Invalid blocklist id");
  const removed = await unblockById(req.params.id);
  if (!removed) return bad(res, "Blocklist entry not found", 404);
  await logSecurityEvent({ eventType: EVENT_TYPES.IP_UNBLOCKED, severity: SEVERITY.LOW,
    description: "IP unblocked by administrator", ip: removed.ip_address, metadata: { adminId: req.user?.id ?? null } });
  return ok(res, removed, "IP unblocked");
};
