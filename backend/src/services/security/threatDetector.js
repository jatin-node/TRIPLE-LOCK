import { recordAttempt, countFailuresByEmail, countFailuresByIp, countDistinctEmailsFailedByIp } from "../../models/loginAttemptModel.js";
import { blockIp, isIpBlocked } from "../../models/blocklistModel.js";
import { lockUser, getActiveLockout } from "../../models/accountLockoutModel.js";
import { getSettings } from "../../models/securitySettingsModel.js";
import { logSecurityEvent } from "./eventLogger.js";
import { autoSuspendIfNeeded } from "./responseActions.js";
import { sendSecurityAlert } from "./mocks/notifierAdapter.js";
import { normalizeIp, isLoopback } from "../../utils/ip.js";
import { EVENT_TYPES, SEVERITY } from "../../utils/securityConstants.js";

const FAILURE_EVENT = {
  PASSWORD: [EVENT_TYPES.LOGIN_FAILED, SEVERITY.LOW],
  OTP: [EVENT_TYPES.OTP_FAILED, SEVERITY.MEDIUM],
  WEBAUTHN: [EVENT_TYPES.WEBAUTHN_FAILED, SEVERITY.MEDIUM],
};
const CREDENTIAL_STUFFING_ACCOUNTS = 5; // distinct accounts failed from one IP

/**
 * Login/MFA modules call this on EVERY failed step:
 *   await recordFailedLogin({ userId, email, ip, deviceId, userAgent, reason: "PASSWORD"|"OTP"|"WEBAUTHN" });
 * It stores the attempt, logs the event, and reacts to attack patterns:
 *   - too many failures on one account  -> BRUTE_FORCE, temporary account lockout
 *   - too many failures from one IP     -> IP block
 *   - many different accounts from one IP -> CREDENTIAL_STUFFING, IP block
 * Never throws. Returns { threats: [...], actions: [...] }.
 */
export const recordFailedLogin = async (rawCtx, deps = {}) => {
  const threats = [];
  const actions = [];
  try {
    const ctx = { reason: "PASSWORD", ...rawCtx, ip: normalizeIp(rawCtx.ip) };
    const settings = deps.settings || (await getSettings());
    const cfg = settings.bruteforce;

    await recordAttempt({ ...ctx, success: false, failureReason: ctx.reason });
    const [eventType, severity] = FAILURE_EVENT[ctx.reason] || FAILURE_EVENT.PASSWORD;
    await logSecurityEvent({
      userId: ctx.userId, deviceId: ctx.deviceId, eventType, severity,
      description: `Failed ${ctx.reason.toLowerCase()} verification`,
      ip: ctx.ip, userAgent: ctx.userAgent, metadata: { email: ctx.email },
    });

    const [byEmail, byIp, distinct] = await Promise.all([
      ctx.email ? countFailuresByEmail(ctx.email, cfg.windowMinutes) : 0,
      ctx.ip ? countFailuresByIp(ctx.ip, cfg.windowMinutes) : 0,
      ctx.ip ? countDistinctEmailsFailedByIp(ctx.ip, cfg.windowMinutes) : 0,
    ]);

    // 1. Brute force on one account
    if (byEmail >= cfg.maxFailuresPerEmail) {
      threats.push("BRUTE_FORCE");
      if (ctx.userId && !(await getActiveLockout(ctx.userId))) {
        await lockUser({ userId: ctx.userId, reason: "Brute force suspected", minutes: cfg.lockoutMinutes });
        await logSecurityEvent({
          userId: ctx.userId, eventType: EVENT_TYPES.BRUTE_FORCE, severity: SEVERITY.HIGH,
          description: `${byEmail} failed attempts in ${cfg.windowMinutes} min`, ip: ctx.ip, userAgent: ctx.userAgent,
        });
        await logSecurityEvent({
          userId: ctx.userId, eventType: EVENT_TYPES.ACCOUNT_LOCKED, severity: SEVERITY.HIGH,
          description: `Account locked for ${cfg.lockoutMinutes} min`, ip: ctx.ip,
        });
        await sendSecurityAlert({ userId: ctx.userId, email: ctx.email, subject: "Account temporarily locked",
          message: "We locked your account after repeated failed sign-ins." });
        actions.push("ACCOUNT_LOCKED");
        if (await autoSuspendIfNeeded(ctx, deps)) actions.push("ACCOUNT_SUSPENDED");
      }
    }

    // 2/3. IP-level attacks (never auto-block loopback, it would lock out local development)
    const stuffing = distinct >= CREDENTIAL_STUFFING_ACCOUNTS;
    const ipFlood = byIp >= cfg.maxFailuresPerIp;
    if (stuffing) threats.push("CREDENTIAL_STUFFING");
    if (ipFlood) threats.push("IP_FLOOD");
    if ((stuffing || ipFlood) && ctx.ip && !isLoopback(ctx.ip) && !(await isIpBlocked(ctx.ip))) {
      const reason = stuffing ? `Credential stuffing: ${distinct} accounts` : `${byIp} failed logins`;
      await blockIp({ ip: ctx.ip, reason, source: "AUTO", minutes: cfg.ipBlockMinutes });
      if (stuffing) {
        await logSecurityEvent({ eventType: EVENT_TYPES.CREDENTIAL_STUFFING, severity: SEVERITY.CRITICAL,
          description: reason, ip: ctx.ip, userAgent: ctx.userAgent, metadata: { distinctAccounts: distinct } });
      }
      await logSecurityEvent({ eventType: EVENT_TYPES.IP_BLOCKED, severity: SEVERITY.HIGH,
        description: `IP blocked for ${cfg.ipBlockMinutes} min: ${reason}`, ip: ctx.ip });
      actions.push("IP_BLOCKED");
    }
  } catch (error) {
    console.error("Threat detection failed:", error.message);
  }
  return { threats, actions };
};
