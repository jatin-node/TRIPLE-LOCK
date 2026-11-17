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

## 3. Implemented Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Backend health check |
| GET | `/api/health/db` | Database connectivity |
| POST | `/api/auth/register` | User registration |
| POST | `/api/auth/login` | Verify password and start a five-minute pending device step |
| POST | `/api/auth/login/device/options` | Create options for a registered device (pending login required) |
| POST | `/api/auth/login/device/verify` | Verify the registered device and create a session |
| POST | `/api/auth/login/enroll/options` | Create first-device enrollment options (pending login required) |
| POST | `/api/auth/login/enroll/verify` | Enroll first device and create a session |
| POST | `/api/auth/login/cancel` | Cancel a pending login attempt |
| POST | `/api/auth/webauthn/authentication/options` | Start passkey sign-in |
| POST | `/api/auth/webauthn/authentication/verify` | Verify passkey and create a session |
| GET | `/api/auth/session` | Return the current user's public session profile |
| POST | `/api/auth/webauthn/registration/options` | Start passkey enrollment (session required) |
| POST | `/api/auth/webauthn/registration/verify` | Verify and save a passkey (session required) |
| POST | `/api/auth/logout` | Revoke the current session |
| GET | `/api/devices` | List the signed-in user's active devices |
| DELETE | `/api/devices/:deviceId` | Revoke a device and its passkey |

### User Registration

**Endpoint:** `POST /api/auth/register`

Request:

```json
{
  "name": "Test User",
  "email": "test@example.com",
  "password": "ExamplePassword123!"
}
```

Successful response: `201 Created`

The response contains the created user's public information. Passwords and password hashes must never be returned.

Possible errors:

- `400` – Invalid registration information.
- `409` – Email already registered.
- `500` – Internal server error.

## 4. Planned API Modules

The following API modules remain planned; endpoints not listed above remain unimplemented. Coordinate future contract changes with the integration lead before implementation.

| Module | Planned functionality |
|---|---|
| Authentication | Password plus passkey/device sign-in, logout and session profile are implemented |
| Additional MFA | Email OTP and TOTP enrollment and verification |
| Security Monitoring | Security events and risk information |
| Admin Console | User management and security-event investigation |

### WebAuthn and Device Authentication

WebAuthn challenge lifetime is five minutes. Challenges are stored in `webauthn_challenges` and tied to an `auth_transactions` row. Each challenge can be consumed once.

**M2 security guarantees:** Registration option generation and verification require an authenticated session; the account ID is taken from that session. A challenge is locked and consumed on its first verification attempt, including an invalid response or duplicate credential, and expired, failed, or previously consumed challenges cannot be used again. Authentication options are anonymous and use discoverable credentials. Authentication verification checks the challenge, origin, relying-party ID, user verification, signature and credential counter; revoked credentials are excluded. Device list and revoke operations are scoped to the session owner, and revoking a device revokes its related sessions and removes its credential.

**Passkey sign-in options:** `POST /api/auth/webauthn/authentication/options`

Request body: none. The response `data` is the WebAuthn request options JSON. The endpoint uses discoverable credentials so it does not need an email address and does not disclose whether an account exists.

**Passkey sign-in verification:** `POST /api/auth/webauthn/authentication/verify`

Request:

```json
{
  "response": {}
}
```

On successful verification, the server returns the user's public profile and sets an opaque session token in an `HttpOnly`, `SameSite=Strict` cookie. The database stores only a SHA-256 hash of that token. The cookie is `Secure` in production. Mutating API requests also require the configured frontend `Origin` in production.

**Passkey enrollment options:** `POST /api/auth/webauthn/registration/options`

Requires the session cookie. Request body: none. The response `data` is the WebAuthn creation options JSON.

**Passkey enrollment verification:** `POST /api/auth/webauthn/registration/verify`

Requires the session cookie.

```json
{
  "response": {},
  "deviceName": "My laptop"
}
```

Returns `201 Created` with the new device's public details. User identity comes from the server-validated session, never from a request body. Credential IDs, public keys, signature counters, transports, device type and backup state are saved to `webauthn_credentials`; private keys remain with the authenticator.

**Device management:** `GET /api/devices` and `DELETE /api/devices/:deviceId` both require the session cookie. Revocation is limited to devices owned by the signed-in user and removes the associated passkey credential.

**Sign-out:** `POST /api/auth/logout` revokes the current session and clears the cookie.

The relying-party configuration comes from `WEBAUTHN_RP_NAME`, `WEBAUTHN_RP_ID` and `WEBAUTHN_ORIGIN` in `backend/.env`. Local development uses `localhost`. Production must set a real RP ID and the exact HTTPS origin used by the WebAuthn client.

**Password plus device sign-in:** `POST /api/auth/login` accepts `{ "email": "...", "password": "..." }`. Unknown emails and wrong passwords receive the same generic `401`. Failed attempts are throttled at five per account or twenty per IP in a fifteen-minute window, with `429` and a `Retry-After` header after the limit. Counters are stored as keyed HMACs in PostgreSQL so raw email/IP bucket identifiers are not stored and limits survive backend restarts. Successful password verification sets a short-lived, `HttpOnly`, `SameSite=Strict` pending-login cookie. The response identifies whether the account must verify an existing device or enroll its first device. The cookie only authorizes the matching device options/verification or enrollment routes; it is not a signed-in session. A full session is issued only after successful WebAuthn verification. First-device enrollment is allowed only while the account has no active passkey; this is rechecked during enrollment while holding a user-row lock. Pending attempts expire after five minutes and can be explicitly canceled with `/api/auth/login/cancel`. Device verification credentials are restricted to the authenticated account. No password, pending token, or WebAuthn secret is stored in browser local storage.

The real-PostgreSQL sign-in suite is `npm run test:login`. It runs only when `RUN_DB_TESTS=1` and `DATABASE_URL` uses localhost, `127.0.0.1`, or `::1`; remote databases are skipped. Apply migration `002_login_rate_limits.sql` first. The suite creates unique test accounts and removes only those account rows, related sessions/authentication transactions, and their keyed throttle buckets in a cleanup hook.

See [`WEBAUTHN_DEVICE_LIFECYCLE.md`](./WEBAUTHN_DEVICE_LIFECYCLE.md) for environment setup, supported origins, enrollment, revocation and validation procedures.

Registration creates the account but does not sign the user in; the UI proceeds through password verification and enrollment of the first passkey before creating a session.

The Electron development window uses the local Vite origin. Packaged desktop builds load the hosted HTTPS app configured by `TRIPLE_LOCK_APP_URL`, which must use the same origin as `WEBAUTHN_ORIGIN`.

## 5. Frontend Integration Rules

- Use the shared Axios client in `services/api.ts`.
- Use `services/apiError.ts` for user-friendly error messages.
- Do not hardcode different backend URLs in components.
- Keep API requests outside presentation-only components where practical.
- Handle loading, success and error states.
- Never display raw server errors to users.
- Do not store passwords or sensitive authentication data in local storage.

## 6. Backend Development Rules

Follow the existing backend structure:

- Routes define endpoints.
- Controllers handle HTTP requests and responses.
- Services implement business logic.
- Models contain database queries.
- Middleware handles shared request processing and authorization.

Use parameterized SQL queries for all database operations.

## 7. Coordination

Before introducing a new endpoint:

1. Discuss the endpoint with the integration lead.
2. Agree on its method, path, request and response format.
3. Coordinate any database schema changes.
4. Implement and test the endpoint.
5. Update this document when the endpoint is integrated.

All modules must follow the same API conventions.
