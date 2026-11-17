# TRIPLE-LOCK backend implementation

This bundle extends the uploaded backend without including `.env` or `node_modules`.

## Install and run

```bash
cd backend
npm install
```

Apply `database/migrations/002_backend_completion.sql` once using the database owner/migration account. Do not rerun migration 001. Then start:

```bash
npm run dev
```

## Added routes

- `GET/PATCH /api/users/me`
- `PATCH /api/users/me/password`
- `POST /api/users/forgot-password`
- `POST /api/users/reset-password`
- `DELETE /api/users/me`
- `GET /api/mfa/methods`
- `DELETE /api/mfa/totp`
- `DELETE /api/mfa/email-otp`
- `POST /api/mfa/recovery/regenerate`
- `/api/webauthn/*` passkey registration, authentication and credential management
- `/api/devices/*` device registration and management
- `/api/security/*` events, risk summary, alerts, login history and step-up transaction
- `POST /api/auth/logout-all`
- `GET /api/auth/session`
- `GET /api/system/version`

Existing authentication and MFA endpoints are retained.

## Environment

Add the WebAuthn variables from `.env.example`. For local development, use `WEBAUTHN_RP_ID=localhost` and `WEBAUTHN_ORIGIN` equal to the exact browser origin. In production, use your real HTTPS origin and matching RP ID.

The email password-reset endpoint sends a one-time reset token via Resend. Configure `RESEND_API_KEY` and `MFA_EMAIL_FROM`.

## Important integration notes

- This implementation uses the existing PostgreSQL schema and adds migration 002 for `last_totp_step` and password-reset token storage.
- Migration 002 must be applied before using password reset or TOTP replay protection.
- Device registration stores device metadata. A device should only be treated as trusted after a separate step-up verification in the client flow; do not use user-agent strings as device proof.
- Security event ingestion is intentionally internal; client users cannot create arbitrary security events.
- Admin APIs are intentionally not included.
- WebAuthn requires browser-side `@simplewebauthn/browser` integration. The backend endpoints return options and verify the browser response; they do not collect biometric data.
- The frontend must call APIs with credentials included (Axios `withCredentials: true`).
- The passkey authentication flow returns a verified authentication transaction. The client should call `POST /api/auth/complete` with its `authTransactionId` to establish the session.
- The account recovery API returns generic forgot-password responses to reduce account enumeration.
- Test in a development database before deploying. This bundle was syntax-checked; live PostgreSQL, Resend delivery, and authenticator/browser flows still require integration testing.
