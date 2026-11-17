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
| POST | `/api/auth/register` | User registration |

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

### Security Monitoring (Member 4)

Base path: `/api/security`. **All endpoints are admin-only** (401 if not authenticated, 403 if not `ADMIN`).
Until real authentication exists, set `MOCK_ADMIN_AUTH=true` in `backend/.env` (ignored when `NODE_ENV=production`).
Successful responses use `{ success, message, data }`; invalid input returns `422`, unknown ids `404`.

| Method | Path | Description |
|---|---|---|
| GET | `/events` | List events. Query: `userId`, `severity` (LOW/MEDIUM/HIGH/CRITICAL), `eventType`, `ip`, `from`, `to`, `limit` (1-200, default 50), `offset`. Returns `{ events, total, limit, offset }` |
| GET | `/events/:id` | One event with `user_email` |
| GET | `/stats?days=7` | Dashboard summary (1-90 days): `totalEvents`, `bySeverity`, `topEventTypes`, `dailyTrend[{day,total,high_critical}]`, `averageRiskScore`, `activeLockouts`, `blockedIps`, `suspendedUsers`, `failedLogins` |
| GET | `/threats` | Live threat view: `activeLockouts`, `blockedIps`, `recentThreats` (last 24 h), `topFailingIps` |
| GET | `/users/:id/risk` | Per-user `riskScore`, `riskLevel` (LOW/MEDIUM/HIGH/CRITICAL/UNKNOWN), `lockedUntil`, behavioural `baseline` summary, `eventsLast30Days`, `recentEvents` |
| POST | `/users/:id/unlock` | Lift lockouts and re-activate a suspended account |
| GET | `/blocklist` | Active blocked IPs |
| POST | `/blocklist` | Body `{ ip, reason?, minutes? }` (omit `minutes` for permanent). An admin cannot block their own IP. Returns `201` |
| DELETE | `/blocklist/:id` | Remove a blocked IP |

**Internal functions for other modules (not HTTP)** are documented in `backend/src/middleware/README_SECURITY_USAGE.md`:
`checkAccess`, `evaluateRisk`, `applyResponse`, `recordFailedLogin`, `recordSuccessfulLogin`, `logSecurityEvent`.

## 4. Planned API Modules

The following are planned contracts, not currently implemented endpoints. Exact paths and payloads will be finalized with the responsible module owner before implementation.

| Module | Planned functionality |
|---|---|
| Authentication | Login, logout and current session |
| Device Authentication | WebAuthn registration and authentication |
| Additional MFA | Email OTP and TOTP enrollment and verification |
| Security Monitoring | Implemented, see section 3 |
| Admin Console | User management and security-event investigation |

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