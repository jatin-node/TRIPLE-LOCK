import rateLimit from "express-rate-limit";
import { logSecurityEvent } from "../services/security/eventLogger.js";
import { normalizeIp } from "../utils/ip.js";
import { EVENT_TYPES, SEVERITY } from "../utils/securityConstants.js";

const make = ({ windowMs, limit, message }) =>
  rateLimit({
    windowMs, limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (req, res) => {
      logSecurityEvent({
        eventType: EVENT_TYPES.RATE_LIMITED, severity: SEVERITY.MEDIUM,
        description: `Rate limit hit on ${req.method} ${req.originalUrl}`, ip: normalizeIp(req.ip), userAgent: req.get("user-agent"),
      });
      res.status(429).json({ success: false, message });
    },
  });

// Strict: mount on login / OTP / WebAuthn routes.
export const authRateLimiter = make({ windowMs: 15 * 60 * 1000, limit: 20, message: "Too many attempts. Please try again later." });
// Loose: general API protection.
export const apiRateLimiter = make({ windowMs: 60 * 1000, limit: 120, message: "Too many requests. Please slow down." });
