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

## 3. Currently Implemented Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Backend health check |
| GET | `/api/health/db` | Database connectivity |
| POST | `/api/auth/register` | Register and create an email-verification transaction |
| POST | `/api/auth/login` | Verify password and create an MFA or enrollment transaction |
| POST | `/api/auth/complete` | Complete a verified transaction and issue an HTTP-only session cookie |
| GET | `/api/auth/me` | Return the current session user |
| POST | `/api/auth/logout` | Revoke the current session |
| POST | `/api/mfa/email-otp/send` | Send an email OTP |
| POST | `/api/mfa/email-otp/verify` | Verify an email OTP |
| POST | `/api/mfa/totp/enroll` | Begin TOTP enrollment |
| POST | `/api/mfa/totp/enroll/verify` | Enable TOTP and issue recovery codes |
| POST | `/api/mfa/totp/verify` | Verify TOTP during login |
| POST | `/api/mfa/recovery/verify` | Consume a recovery code during login |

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

Successful response: `201 Created`; includes the new user's public information and `authTransactionId` for email verification. Registration is not complete until the email OTP is verified.

The response contains the created user's public information. Passwords and password hashes must never be returned.

Possible errors:

- `400` – Invalid registration information.
- `409` – Email already registered.
- `500` – Internal server error.

## 4. Remaining API Modules

The following modules remain planned; paths and payloads will be finalized with their owners before implementation.

| Module | Planned functionality |
|---|---|
| Device Authentication | WebAuthn registration and authentication |
| Security Monitoring | Security events and risk information |
| Admin Console | User management and security-event investigation |

## 5. Email OTP and TOTP (Member 3)

The authentication endpoints create `auth_transactions` before MFA endpoints are called. Transaction IDs are bound to a user, purpose, expiry and password-verification state; callers cannot choose a user ID. LOGIN and MFA_ENROLLMENT transactions are accepted only after `password_verified_at` is set. Registration transactions can issue an email verification code. Users without an enabled MFA method must enroll an email or TOTP factor during login before a session is issued.

All requests use the shared response envelope. Email codes are six digits, expire after 10 minutes, allow five attempts, and can be resent once per minute. TOTP follows RFC 6238 (SHA-1, 30-second period, six digits) with a one-period clock-skew window. A previously accepted time step cannot be reused.

| Method | Endpoint | Request | Purpose |
|---|---|---|---|
| POST | `/api/mfa/email-otp/send` | `{ "authTransactionId": "uuid" }` | Send OTP for a valid registration, login, or MFA enrollment transaction |
| POST | `/api/mfa/email-otp/verify` | `{ "authTransactionId": "uuid", "code": "123456" }` | Verify OTP and mark the transaction's MFA factor complete |
| POST | `/api/mfa/totp/enroll` | `{ "authTransactionId": "uuid" }` | Create a pending TOTP secret for an authenticated MFA enrollment transaction |
| POST | `/api/mfa/totp/enroll/verify` | `{ "authTransactionId": "uuid", "code": "123456" }` | Verify first authenticator code and enable TOTP |
| POST | `/api/mfa/totp/verify` | `{ "authTransactionId": "uuid", "code": "123456" }` | Verify enabled TOTP for a password-verified login transaction |
| POST | `/api/mfa/recovery/verify` | `{ "authTransactionId": "uuid", "code": "A1B2C3D4E5" }` | Consume a one-time recovery code for a password-verified login transaction |

The enrollment response contains a one-time `secret` and `otpauthUri` so the UI can display a QR code or manual entry key. Successful TOTP enrollment returns eight one-time recovery codes; display them once and ask the user to store them. Do not persist or log these responses. TOTP secrets are encrypted with AES-256-GCM at rest. Email OTP and recovery-code hashes use a server-side HMAC pepper; plaintext codes are never stored.

Email delivery uses the Resend API. Configure `RESEND_API_KEY`, a verified `MFA_EMAIL_FROM`, a random `MFA_OTP_PEPPER` of at least 32 characters, and a random 32-byte `TOTP_ENCRYPTION_KEY` (64 hex characters or base64). The integration lead must create/validate auth transactions and continue the login only after `mfa_verified_at` is set.

MFA routes are transaction-bound and do not create sessions. `/api/auth/complete` creates a 12-hour session only after required verification succeeds. Session tokens are stored as SHA-256 hashes in PostgreSQL and sent to the frontend only in an HTTP-only, SameSite=Lax cookie. Keep transaction IDs within the active authentication flow, and do not expose enrollment calls before password verification.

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
