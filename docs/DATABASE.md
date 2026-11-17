# Database Documentation

TRIPLE-LOCK uses PostgreSQL hosted on Neon.

The backend communicates with PostgreSQL using the native `pg` package and parameterized SQL queries. No ORM is used.

## 1. Database Configuration

| Property | Configuration |
|---|---|
| Database | PostgreSQL |
| Hosting | Neon |
| Database driver | `pg` |
| Query language | SQL |
| Primary key strategy | UUID |
| Naming convention | lowercase snake_case |

Database connection configuration:

```text
backend/src/config/database.js
```

Database credentials must be configured through `backend/.env`.

## 2. Database Schema

The initial schema is maintained in:

```text
backend/database/migrations/001_initial_schema.sql
```

The initial schema contains ten core tables. Additive migration `002_login_rate_limits.sql` creates a separate operational table for shared login throttling.

| Table | Purpose |
|---|---|
| `users` | User account information, email and password hash |
| `devices` | Registered devices and device information; M2 owns enrollment and revocation |
| `webauthn_credentials` | M2-owned WebAuthn credential IDs, public keys, signature counters and authenticator metadata |
| `mfa_methods` | Enrolled authentication methods |
| `otp_challenges` | Email OTP verification challenges |
| `webauthn_challenges` | M2-owned, expiring, single-use registration and authentication challenges |
| `auth_transactions` | Tracks authentication transactions and verification progress |
| `sessions` | User sessions and session token hashes; passkey sign-in creates sessions, and the session helper can be reused by M1 |
| `security_events` | Authentication and security-related event records |
| `recovery_codes` | Account recovery code hashes and usage status |
| `login_attempt_buckets` | HMAC-keyed account/IP failed-password counters with expiry; added by migration 002 |

## 3. Table Ownership

The following ownership is the agreed initial responsibility allocation. Shared tables must be coordinated before schema modifications.

| Table | Primary Owner | Responsibility |
|---|---|---|
| `users` | Member 1 | Account structure and registration |
| `devices` | Member 2 | Device registration and management |
| `webauthn_credentials` | Member 2 | WebAuthn credential management |
| `mfa_methods` | Member 3 | MFA enrollment and configuration |
| `otp_challenges` | Member 3 | Email OTP challenges |
| `webauthn_challenges` | Member 2 | WebAuthn challenge lifecycle |
| `auth_transactions` | Member 1 + all module owners | Shared authentication transaction state |
| `sessions` | Member 1 | Session creation and management |
| `security_events` | Member 4 | Security-event recording and analysis |
| `recovery_codes` | Member 3 + Member 1 | Recovery-code verification and account recovery |
| `login_attempt_buckets` | Member 1 + Member 2 | Shared failed-password throttling with keyed identifiers |

**Member 5 – Admin Console:** Primarily reads and manages information through authorized backend APIs. The admin module should not independently create duplicate user, device or security-event tables.

Table ownership does not imply unrestricted access. Other modules may need to read or update shared data through agreed backend services.

## 4. Database Development Rules

- Use lowercase snake_case for table and column names.
- Use UUIDs for primary keys.
- Define foreign-key relationships for related records.
- Use parameterized SQL queries.
- Never concatenate user input into SQL statements.
- Do not store plaintext passwords, OTPs, recovery codes or session tokens.
- Store sensitive authentication secrets using appropriate encryption or hashing.
- Coordinate changes to shared tables before implementing them.
- Do not create duplicate tables for functionality that already exists.

## 5. Database Access in Backend

Database connection:

```javascript
import pool from "../config/database.js";
```

Example parameterized query:

```javascript
const result = await pool.query(
  "SELECT id, name, email FROM users WHERE id = $1",
  [userId]
);

return result.rows[0] || null;
```

Database queries should be maintained in the appropriate files under:

```text
backend/src/models/
```

Business logic should remain in the service layer.

## 6. Schema Changes and Migrations

Existing initial migration:

```text
backend/database/migrations/001_initial_schema.sql
```

Rules for future changes:

1. Discuss the proposed change with the integration lead.
2. Create a new numbered SQL migration.
3. Never overwrite the initial migration after it has been applied to the shared database.
4. Review foreign keys, constraints and indexes.
5. Test the migration before applying it to the shared database.
6. Keep migration files committed to GitHub.

Example future migration names:

```text
003_add_device_fields.sql
004_update_authentication_constraints.sql
```

Do not execute the initial schema again on the existing database.

## 7. Important Security Rules

- Passwords must be hashed using Argon2id.
- WebAuthn private authentication material must not be stored by the application; credentials use public keys.
- TOTP secrets must be encrypted at rest.
- OTPs and recovery codes should be stored as hashes.
- Session tokens should be stored as hashes. The M2 passkey flow issues an opaque token in an HttpOnly cookie and stores only its SHA-256 hash in `sessions`.
- Sensitive data must not appear in API responses or application logs.
- Database access must be restricted to authorized backend operations.

## 8. M2 Database Integrity Validation

Run `npm run test:db` from `backend/` to apply migrations 001 and 002 to a disposable in-memory PostgreSQL-compatible database and verify key constraints and indexes with sample rows. This does not connect to or modify Neon. To install only migration 002 on a database where migration 001 has already been applied, configure `DATABASE_URL` and run `npm run migrate:login-throttle`. To inspect the already-migrated shared database, run `npm run test:db:shared`; that check is read-only. Never rerun the initial schema on the shared database. Migration 002 must be reviewed and applied by an account with schema-change permission before deploying the updated login code.
