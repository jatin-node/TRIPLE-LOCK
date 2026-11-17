import { insertEvent } from "../../models/securityEventModel.js";
import { SEVERITY } from "../../utils/securityConstants.js";

const VALID_SEVERITIES = new Set(Object.values(SEVERITY));

/**
 * Record a security event. Other modules call this, e.g.:
 *   await logSecurityEvent({ userId, eventType: EVENT_TYPES.OTP_FAILED,
 *                            severity: SEVERITY.MEDIUM, ip: req.ip, userAgent });
 *
 * Never throws: a logging failure must not break authentication.
 * Returns the saved row, or null if it could not be saved.
 */
export const logSecurityEvent = async (event) => {
  try {
    if (!event?.eventType) {
      throw new Error("eventType is required");
    }

    const severity = event.severity ?? SEVERITY.LOW;
    if (!VALID_SEVERITIES.has(severity)) {
      throw new Error(`invalid severity: ${severity}`);
    }

    let riskScore = event.riskScore ?? null;
    if (riskScore !== null) {
      riskScore = Math.max(0, Math.min(100, Math.round(Number(riskScore))));
      if (Number.isNaN(riskScore)) riskScore = null;
    }

    return await insertEvent({ ...event, severity, riskScore });
  } catch (error) {
    console.error("Security event logging failed:", error.message);
    return null;
  }
};
