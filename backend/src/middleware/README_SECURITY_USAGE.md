# Security monitoring: how other modules plug in

## Login flow (Member 1)
```js
import { checkAccess } from "../services/security/accessGuard.js";
import { evaluateRisk } from "../services/security/riskEngine.js";
import { applyResponse } from "../services/security/responseActions.js";
import { recordFailedLogin } from "../services/security/threatDetector.js";
import { recordSuccessfulLogin } from "../services/security/baselineUpdater.js";

// 1. before verifying the password
const g = await checkAccess({ userId, ip: req.ip });
if (!g.allowed) return res.status(403).json({ success: false, message: g.message });

// 2. wrong password / OTP / WebAuthn
await recordFailedLogin({ userId, email, ip: req.ip, deviceId, userAgent, reason: "PASSWORD" }); // or "OTP" | "WEBAUTHN"

// 3. after the password is verified
const risk = await evaluateRisk({ userId, email, ip: req.ip, deviceId, userAgent, authTransactionId });
const out = await applyResponse({ userId, email, ip: req.ip, deviceId, userAgent, authTransactionId }, risk);
if (!out.allowed) return res.status(403).json({ success: false, message: "Sign-in blocked for security reasons." });
// save risk.score -> auth_transactions.risk_score ; merge risk.additionalFactors -> required_factors

// 4. after a fully successful login
await recordSuccessfulLogin({ userId, email, ip: req.ip, deviceId, userAgent });
```

## app.js (integration lead, 3 lines)
```js
import { ipBlockCheck } from "./middleware/ipBlockCheck.js";
import { authRateLimiter, apiRateLimiter } from "./middleware/rateLimiter.js";
app.set("trust proxy", 1);                       // only if behind a proxy/load balancer
app.use(apiRateLimiter, ipBlockCheck);           // before the routes
app.use("/api/auth", authRateLimiter);           // strict limiter on auth endpoints
```
