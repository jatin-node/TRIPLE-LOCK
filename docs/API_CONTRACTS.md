# API Contracts

This document defines the API communication conventions for TRIPLE-LOCK.

All frontend modules must communicate with the backend through the shared Axios instance.

## 1. Base Configuration

**Development API URL:**

```text
http://127.0.0.1:5000/api
```

**Frontend Axios client:**

```text
frontend/src/services/api.ts
```

Use the shared client:

```typescript
import api from '../services/api';
```

Do not create separate Axios instances for individual modules.

## 2. API Response Format

### Success Response

```json
{
  "success": true,
  "message": "Operation successful",
  "data": {}
}
```

### Error Response

```json
{
  "success": false,
  "message": "A user-friendly error message"
}
```

Use appropriate HTTP status codes.

| Status | Meaning |
|---|---|
| 200 | Successful request |
| 201 | Resource created |
| 400 | Invalid request |
| 401 | Authentication required or failed |
| 403 | Access forbidden |
| 404 | Resource not found |
| 409 | Resource conflict |
| 422 | Validation failure |
| 429 | Too many requests |
| 500 | Internal server error |
| 503 | Service unavailable |

Never return stack traces, SQL errors, credentials or internal implementation details to the frontend.

## 3. Endpoint Inventory and Frontend Coverage

The current React UI calls the authentication and email/TOTP MFA endpoints marked **UI** below. The other endpoints are implemented on the backend, but are **not currently called by a frontend page**. Do not treat backend availability as evidence of a finished frontend workflow.

All API responses use the success/error envelope in section 2. Authenticated endpoints require the `triple_lock_session` HTTP-only cookie; the shared Axios client sends it with `withCredentials: true`.

### Health and system

| Method | Endpoint | Authentication | Frontend |
|---|---|---|---|
| GET | `/api/health` | No | Not used |
| GET | `/api/health/db` | No | Not used |
| GET | `/api/system/version` | No | Not used |

### Authentication

| Method | Endpoint | Authentication | Frontend |
|---|---|---|---|
| POST | `/api/auth/register` | No | UI |
| POST | `/api/auth/login` | No | UI |
| POST | `/api/auth/complete` | No; transaction-bound | UI |
| GET | `/api/auth/me` | Session cookie | Not used |
| GET | `/api/auth/session` | Session cookie | Not used (alias of `/me`) |
| POST | `/api/auth/logout` | Session cookie optional | Not used |
| POST | `/api/auth/logout-all` | Session cookie | Not used |

`POST /api/auth/register` accepts `{ "name", "email", "password" }` and returns `201` with public user fields and an `authTransactionId`. The account is not email-verified until its registration email OTP is confirmed.

`POST /api/auth/login` accepts `{ "email", "password" }`. It returns an `authTransactionId` and either `requiresMfa: true` with `availableFactors` (`email`, `totp`, and/or `recovery`) or `requiresMfaSetup: true`. The current UI selects the next MFA screen from these fields.

`POST /api/auth/complete` accepts `{ "authTransactionId" }`. It creates a 12-hour session and sets the HTTP-only cookie only when that transaction's required factors have been verified.

### Multi-factor authentication

| Method | Endpoint | Authentication | Frontend |
|---|---|---|---|
| POST | `/api/mfa/email-otp/send` | Transaction-bound | UI |
| POST | `/api/mfa/email-otp/verify` | Transaction-bound | UI |
| POST | `/api/mfa/totp/enroll` | Transaction-bound | UI |
| POST | `/api/mfa/totp/enroll/verify` | Transaction-bound | UI |
| POST | `/api/mfa/totp/verify` | Transaction-bound | UI |
| POST | `/api/mfa/recovery/verify` | Transaction-bound | UI |
| GET | `/api/mfa/methods` | Session cookie | Not used |
| DELETE | `/api/mfa/:type` (`totp` or `email-otp`) | Session cookie | Not used |
| POST | `/api/mfa/recovery/regenerate` | Session cookie | Not used |

OTP requests use `{ "authTransactionId" }`; verification adds `{ "code" }`. Email OTPs are six digits, expire after 10 minutes, allow five attempts, and can be resent once per minute. TOTP follows RFC 6238 (SHA-1, 30-second period, six digits) with a one-step clock-skew window and replay protection. TOTP enrollment returns a secret and `otpauthUri`; successful enrollment returns eight one-time recovery codes. Do not persist or log these values.

### Account, device, security, and passkey APIs

These routes are implemented but not currently connected to frontend screens.

| Method | Endpoint | Authentication | Purpose |
|---|---|---|---|
| POST | `/api/users/forgot-password` | No | Request a password-reset email; response is generic |
| POST | `/api/users/reset-password` | No; reset transaction/token | Reset password |
| GET | `/api/users/me` | Session cookie | Read profile |
| PATCH | `/api/users/me` | Session cookie | Update `{ "name" }` |
| PATCH | `/api/users/me/password` | Session cookie | Change `{ "currentPassword", "newPassword" }` |
| DELETE | `/api/users/me` | Session cookie | Delete account after `{ "password" }` confirmation |
| GET | `/api/devices` | Session cookie | List devices |
| POST | `/api/devices/register` | Session cookie | Register device metadata |
| POST | `/api/devices/verify` | Session cookie | Verify `{ "deviceId" }` |
| GET | `/api/devices/:id` | Session cookie | Read device |
| POST | `/api/devices/:id/trust` | Session cookie | Trust device |
| POST | `/api/devices/:id/revoke` | Session cookie | Revoke device and its sessions |
| DELETE | `/api/devices/:id` | Session cookie | Remove device and its sessions |
| GET | `/api/security/events` | Session cookie | List events; supports `limit`, `offset`, `severity` |
| GET | `/api/security/events/:id` | Session cookie | Read event |
| GET | `/api/security/risk` | Session cookie | Read risk summary |
| GET | `/api/security/login-history` | Session cookie | Read session history; supports `limit` |
| GET | `/api/security/alerts` | Session cookie | Read high-severity alerts |
| POST | `/api/security/step-up` | Session cookie | Create an MFA step-up transaction |
| POST | `/api/webauthn/register/options` | Session cookie | Begin passkey registration |
| POST | `/api/webauthn/register/verify` | Session cookie | Verify registration `{ "authTransactionId", "response" }` |
| POST | `/api/webauthn/register/signup/options` | Email-verified registration transaction | Begin optional face/device credential setup |
| POST | `/api/webauthn/register/signup/verify` | Email-verified registration transaction | Verify optional signup credential setup |
| POST | `/api/webauthn/login/options` | No | Begin passkey login with `{ "email" }` |
| POST | `/api/webauthn/login/verify` | Transaction-bound | Verify login `{ "authTransactionId", "response" }` |
| POST | `/api/webauthn/face-scan/options` | No | Begin platform-authenticator face scan with `{ "email" }` |
| POST | `/api/webauthn/face-scan/verify` | Transaction-bound | Verify the signed platform-authenticator response |
| GET | `/api/webauthn/credentials` | Session cookie | List passkeys |
| DELETE | `/api/webauthn/credentials/:id` | Session cookie | Remove passkey |

The WebAuthn routes provide server options and response verification, and the login screen uses the browser-side WebAuthn integration for face/device verification. Registration currently requires the additive schema migration in `backend/database/migrations/002_backend_completion.sql`; TOTP replay protection and password-reset tokens also depend on that migration.

The face-scan endpoints use WebAuthn platform authenticators with `userVerification: "required"`.
The browser and operating system decide whether that verification uses face recognition,
fingerprint, or a device PIN. The backend receives only the signed WebAuthn assertion;
it does not store or process face images. After a successful verification, call
`POST /api/auth/complete` with the returned `authTransactionId` to create the session.
During signup, email verification is still required first. The signup screen then offers
optional platform credential setup through `/api/webauthn/register/signup/options` and
`/api/webauthn/register/signup/verify`; choosing “Skip for now” leaves the account usable
without a face/device credential.

## 4. MFA and Session Requirements

Authentication endpoints create `auth_transactions` before MFA endpoints are called. Transaction IDs are bound to a user, purpose, expiry and (for password login/enrollment) password-verification state; callers cannot choose a user ID. Registration transactions can issue an email verification code. Users without an enabled MFA method must enroll an email or TOTP factor during login before a session is issued.

Email delivery uses the configured Resend integration. Set `RESEND_API_KEY`, a verified `MFA_EMAIL_FROM`, an `MFA_OTP_PEPPER` of at least 32 characters, and a random 32-byte `TOTP_ENCRYPTION_KEY` (64 hex characters or base64). MFA routes are transaction-bound and do not create sessions. Session tokens are stored as SHA-256 hashes in PostgreSQL and sent only in an HTTP-only, SameSite=Lax cookie.

## 6. Frontend Integration Rules

- Use the shared Axios client in `services/api.ts`.
- Use `services/apiError.ts` for user-friendly error messages.
- Do not hardcode different backend URLs in components.
- Keep API requests outside presentation-only components where practical.
- Handle loading, success and error states.
- Never display raw server errors to users.
- Do not store passwords or sensitive authentication data in local storage.

## 7. Backend Development Rules

Follow the existing backend structure:

- Routes define endpoints.
- Controllers handle HTTP requests and responses.
- Services implement business logic.
- Models contain database queries.
- Middleware handles shared request processing and authorization.

Use parameterized SQL queries for all database operations.

## 8. Coordination

Before introducing a new endpoint:

1. Discuss the endpoint with the integration lead.
2. Agree on its method, path, request and response format.
3. Coordinate any database schema changes.
4. Implement and test the endpoint.
5. Update this document when the endpoint is integrated.

All modules must follow the same API conventions.
