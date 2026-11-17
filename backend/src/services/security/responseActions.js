import { logSecurityEvent } from "./eventLogger.js";
import { getSettings } from "../../models/securitySettingsModel.js";
import { countRecentEvents } from "../../models/securityEventModel.js";
import { releaseLockouts, getUserStatus, setUserStatus } from "../../models/accountLockoutModel.js";
import { sendSecurityAlert } from "./mocks/notifierAdapter.js";
import { revokeUserSessions } from "./mocks/sessionAdapter.js";
import { DECISION, EVENT_TYPES, SEVERITY } from "../../utils/securityConstants.js";

/**
 * Suspend the account if it keeps triggering critical events (settings.auto_suspend).
 * Returns true if the account was suspended now.
 */
export const autoSuspendIfNeeded = async (ctx, deps = {}) => {
  if (!ctx.userId) return false;
  const settings = deps.settings || (await getSettings());
  const { criticalEventsThreshold, windowHours } = settings.auto_suspend;
  const n = await countRecentEvents(ctx.userId, [EVENT_TYPES.ACCESS_BLOCKED, EVENT_TYPES.BRUTE_FORCE], windowHours * 60);
  if (n < criticalEventsThreshold) return false;
  if ((await getUserStatus(ctx.userId)) !== "ACTIVE") return false;

  await setUserStatus(ctx.userId, "SUSPENDED");
  await revokeUserSessions(ctx.userId);
  await logSecurityEvent({
    userId: ctx.userId, eventType: EVENT_TYPES.ACCOUNT_SUSPENDED, severity: SEVERITY.CRITICAL,
    description: `Auto-suspended after ${n} critical events in ${windowHours}h`,
    ip: ctx.ip, userAgent: ctx.userAgent, metadata: { count: n },
  });
  await sendSecurityAlert({ userId: ctx.userId, email: ctx.email, subject: "Your account was suspended",
    message: "Repeated suspicious activity was detected. Contact an administrator." });
  return true;
};

/**
 * Acts on a risk decision from evaluateRisk(). Login module usage:
 *   const out = await applyResponse(ctx, risk);
 *   if (!out.allowed) -> reject the login
 * STEP_UP needs no action here (login merges risk.additionalFactors itself).
 */
export const applyResponse = async (ctx, risk, deps = {}) => {
  const actions = [];
  try {
    if (risk.decision === DECISION.RESTRICT || risk.decision === DECISION.BLOCK) {
      await sendSecurityAlert({
        userId: ctx.userId, email: ctx.email,
        subject: risk.decision === DECISION.BLOCK ? "Sign-in attempt blocked" : "Unusual sign-in needs extra verification",
        message: `Risk ${risk.score}/100. ${risk.reasons.slice(0, 3).join("; ")}`,
      });
      actions.push("USER_ALERTED");
    }
    if (risk.decision === DECISION.BLOCK) {
      await logSecurityEvent({
        userId: ctx.userId, deviceId: ctx.deviceId, authTransactionId: ctx.authTransactionId,
        eventType: EVENT_TYPES.ACCESS_BLOCKED, severity: SEVERITY.CRITICAL,
        description: `Login blocked (risk ${risk.score}/100)`,
        ip: ctx.ip, userAgent: ctx.userAgent, riskScore: risk.score,
        metadata: { reasons: risk.reasons },
      });
      actions.push("ACCESS_BLOCKED");
      if (await autoSuspendIfNeeded(ctx, deps)) actions.push("ACCOUNT_SUSPENDED");
    }
  } catch (error) {
    console.error("applyResponse failed:", error.message);
  }
  return { allowed: risk.decision !== DECISION.BLOCK, actions };
};

// Admin action (used by the Phase 5 API): lift lockouts and re-activate a suspended user.
export const unlockUser = async (userId, adminId = null) => {
  const released = await releaseLockouts(userId, adminId);
  let reactivated = false;
  if ((await getUserStatus(userId)) === "SUSPENDED") {
    await setUserStatus(userId, "ACTIVE");
    reactivated = true;
  }
  await logSecurityEvent({
    userId, eventType: EVENT_TYPES.ACCOUNT_UNLOCKED, severity: SEVERITY.LOW,
    description: "Account unlocked by administrator", metadata: { adminId, released, reactivated },
  });
  return { released, reactivated };
};
