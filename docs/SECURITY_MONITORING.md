# Security Monitoring & Risk Analysis (Member 4)

Scores every sign-in for risk, detects attacks, reacts automatically, and gives admins a dashboard.

## How it works
```
Login module ──► checkAccess ──► (password) ──► evaluateRisk ──► applyResponse ──► recordSuccessfulLogin
                    │                │              │  rules (9, explainable) + Isolation Forest (ML)
                    │                │              └─► score 0-100 ► ALLOW / STEP_UP / RESTRICT / BLOCK
          failures ─┴─► recordFailedLogin ─► brute force ► lockout │ IP flood / stuffing ► IP block │ repeated criticals ► suspend
Admin Console ──► /api/security/*
```
| Score | Decision | Effect |
|---|---|---|
| 0-30 | ALLOW | nothing extra |
| 31-60 | STEP_UP | add `MFA` to required factors |
| 61-80 | RESTRICT | add `WEBAUTHN` + `MFA`, alert the user |
| 81-100 | BLOCK | deny, alert, log `ACCESS_BLOCKED`; 3 critical events in 24 h suspend the account |

Final score = 60% rules + 40% ML (weights and thresholds live in the `security_settings` table, cached 30 s).

## Setup
```bash
docker compose up -d                       # local Postgres on :5433, runs migrations 001 + 002
cp backend/.env.local.example backend/.env # local DATABASE_URL + MOCK_ADMIN_AUTH=true
cd backend && npm install && npm run dev
cd ../frontend && npm install && npm run dev
```
**Shared Neon database:** this project is currently running in compatibility mode and uses
the existing `auth_transactions`, `security_events`, and `users` tables. Do not apply
migration 002 to the shared database unless the integration lead explicitly approves adding
the optional monitoring tables.

## Tests
```bash
cd backend && npm test                                   # 16 pure tests, no database needed
RUN_DB_TESTS=1 DATABASE_URL=<LOCAL db> npm test          # all 32, incl. API + end-to-end pipeline
```
DB tests create and delete their own data, and **refuse to run against any `neon.tech` URL**.
Frontend checks remain the responsibility of the frontend/admin-console owner.

## Integration contract (other members)
See `backend/src/middleware/README_SECURITY_USAGE.md` for copy-paste code. Summary:
- Member 1 (login): `checkAccess`, `recordFailedLogin`, `evaluateRisk`, `applyResponse`, `recordSuccessfulLogin`; save `risk.score` to `auth_transactions.risk_score` and merge `risk.additionalFactors` into `required_factors`.
- Member 3 (MFA): call `recordFailedLogin({ ..., reason: "OTP" | "WEBAUTHN" })` on failures.
- Member 5 (admin): consume `/api/security/*` for the admin console (see `API_CONTRACTS.md`).
- Integration lead: 3 lines in `app.js` for `ipBlockCheck` + rate limiters (see the usage README).

## Mocks to replace before production
| Mock | File | Replace with | Notes |
|---|---|---|---|
| Admin auth | `middleware/requireAdmin.js` | Real session auth setting `req.user = { id, role }` | Remove the `MOCK_ADMIN_AUTH` branch |
| Geo lookup | `services/security/mocks/geoAdapter.js` | MaxMind GeoLite2 or similar, same `{country, city, lat, lon}` shape | Until then public IPs are `UNKNOWN`, so country/travel rules stay quiet |
| Alerts | `mocks/notifierAdapter.js` | Member 3's mailer, same `sendSecurityAlert` signature | Currently logs to console |
| Session revoke | `mocks/sessionAdapter.js` | Member 1's session service, same `revokeUserSessions` signature | Used on auto-suspend |

## Known limits and trade-offs
- **ML is trained on synthetic data** (AUC 0.97, 86% detection / 2.7% false positives at score 40, on synthetic held-out data). Re-measure on real logins; `trainAnomalyModel(realRows)` retrains it, but no export job exists yet.
- **Lockout can be abused** to annoy a user (5 bad guesses lock for 15 min). Mitigated by short locks, IP blocks, and BLOCK decisions not locking the owner. Login should also return a generic message for unknown emails so `checkAccess` messages do not reveal which accounts exist.
- **Single-instance assumptions:** rate limiter counters and the settings cache are per-process. Use a shared store (e.g. Redis) if the backend is scaled out. Set `app.set("trust proxy", 1)` behind a proxy so `req.ip` is the client.
- `security_events` and `auth_transactions` grow without limit; add a retention job later.
- Not yet verified against the shared Neon database or in a real browser.

## Tuning
```sql
UPDATE security_settings SET value = '{"stepUp":25,"restrict":55,"block":80}' WHERE key = 'risk_thresholds';
```
Keys: `risk_thresholds`, `risk_weights`, `bruteforce`, `auto_suspend`.

## Files outside our own area that this module touches (for the PR)
`backend/src/app.js` (security middleware and routes), `backend/package.json` + lock (`express-rate-limit`, `test` script), `docs/API_CONTRACTS.md`, and `docs/DATABASE.md`. Everything else is new.
