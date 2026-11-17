# Production Readiness

The repository now has production-oriented code safeguards, but a release is not production-ready until the deployment configuration, database migration, and end-to-end checks below are completed. Do not use the shared team database for automated login tests.

## Required deployment configuration

Backend runtime validation requires:

- `NODE_ENV=production`.
- A remote PostgreSQL `DATABASE_URL` using `sslmode=require`, `verify-ca`, or `verify-full`.
- `FRONTEND_URL` as the exact public HTTPS origin, without a trailing slash or path.
- `WEBAUTHN_RP_NAME`, a valid parent-domain `WEBAUTHN_RP_ID`, and `WEBAUTHN_ORIGIN` exactly matching `FRONTEND_URL`.
- A random `LOGIN_THROTTLE_SECRET` of at least 32 characters. Store it in the deployment secret manager and keep it stable across API instances.
- `TRUST_PROXY` set only when behind a trusted reverse proxy. Use its exact hop count or trusted proxy CIDRs; do not blindly trust forwarded headers.
- A hosted frontend and API under one HTTPS origin, with `/api` routed to the backend. Set `VITE_API_BASE_URL=/api` for production builds if `frontend/.env` was copied from the development template.
- For packaged Electron, `TRIPLE_LOCK_APP_URL` must point to the same hosted HTTPS frontend origin used for WebAuthn.

The backend fails at startup when required production origins, TLS database settings, or throttle secrets are missing. It also checks database connectivity and confirms migration 002 is installed before accepting requests.

## Database migration

Migration `001_initial_schema.sql` remains the already-applied initial schema. Apply only the additive migration below to an existing database:

```text
cd backend
npm run migrate:login-throttle
```

This creates `login_attempt_buckets`, which the backend needs for shared account/IP throttling. Have the database owner review and apply it; do not rerun migration 001. The migration command is explicit and does not run automatically during server startup.

## Verification before release

1. Run `npm run lint` and `npm run build` in `frontend/`.
2. Run `npm test` in `backend/`.
3. Against a disposable local PostgreSQL database with migration 001 applied, apply migration 002, then run `RUN_DB_TESTS=1 npm run test:login`. The test refuses non-local PostgreSQL hosts and cleans up its uniquely created data.
4. Run the browser virtual-authenticator test on a host where Chrome can reach localhost, then manually test Windows Hello or a physical security key in a supported browser.
5. Configure gateway/WAF request limits for volumetric and distributed abuse, then verify HTTPS, the reverse-proxy route, trusted-proxy settings, cookie behavior, server headers (including HSTS and `frame-ancestors`), logs, backups, restore, and rollback in the actual deployment environment.
6. Run a dependency vulnerability scan and review the exact production lockfiles before release.

## Product scope still outside this code hardening

Email verification, email OTP/TOTP and recovery, security-event recording/risk analysis, and the admin console remain planned modules in the API contract. Those features need implementation and security review before TRIPLE-LOCK can be represented as a complete authentication/security product. The app currently accepts unverified email addresses during account creation.

The PostgreSQL login throttle is shared across backend instances. It stores HMAC account/IP bucket keys, not raw bucket identifiers. Auth transaction rows are retained for audit; define and approve a retention period for those rows and related security records before operating at scale.
