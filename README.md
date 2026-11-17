# TRIPLE-LOCK

**Desktop Authentication and Security Monitoring Application**

TRIPLE-LOCK is a desktop application developed using Electron, React, TypeScript, Node.js, Express and PostgreSQL. It aims to provide multi-layered authentication, device verification, additional MFA mechanisms and security monitoring.

## Tech Stack

| Component | Technology |
|---|---|
| Desktop | Electron |
| Frontend | React, TypeScript, Vite |
| HTTP Client | Axios |
| Backend | Node.js, Express.js |
| Database | PostgreSQL (Neon) |
| Database Driver | `pg` (Native SQL) |
| Password Hashing | Argon2id (`@node-rs/argon2`) |
| WebAuthn | `@simplewebauthn/server` and browser WebAuthn APIs |

## Project Structure

```text
TRIPLE-LOCK/
│
├── backend/
│   ├── database/       # SQL migrations and database schema
│   ├── test/           # Backend, browser and database integrity checks
│   └── src/
│       ├── config/       # Database configuration
│       ├── controllers/  # HTTP request and response handling
│       ├── middleware/   # Request processing and authentication
│       ├── models/       # Database queries
│       ├── routes/       # API endpoint definitions
│       ├── services/     # Business logic
│       ├── utils/        # Reusable utilities
│       ├── app.js        # Express application configuration
│       └── server.js     # Backend entry point
│
├── desktop/              # Electron main and preload processes
│
├── frontend/
│   └── src/
│       ├── components/   # React UI components
│       ├── styles/       # CSS stylesheets
│       ├── App.tsx       # Root React component
│       └── main.tsx      # Frontend entry point
│
├── .gitignore
└── README.md
```

## Prerequisites

- Node.js 22
- npm
- Git
- Access to the project Neon PostgreSQL database

## Installation

**1. Clone the repository**

```bash
git clone https://github.com/jatin-node/TRIPLE-LOCK.git
cd TRIPLE-LOCK
```

**2. Install frontend dependencies**

```bash
cd frontend
npm install
```

**3. Install backend dependencies**

Open another terminal from the project root:

```bash
cd backend
npm install
```

## Environment Configuration

Create local environment files using the provided templates.

**Backend:**

```cmd
cd backend
copy .env.example .env
```

Configure `backend/.env`:

```env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
DATABASE_URL=YOUR_NEON_CONNECTION_STRING
WEBAUTHN_RP_NAME=TRIPLE-LOCK
WEBAUTHN_RP_ID=localhost
WEBAUTHN_ORIGIN=http://localhost:5173
LOGIN_THROTTLE_SECRET=replace-with-a-random-secret-of-at-least-32-characters
TRUST_PROXY=
```

**Frontend:**

```cmd
cd frontend
copy .env.example .env
```

Configure `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

Never commit actual `.env` files or expose database credentials.

When `001_initial_schema.sql` is already applied, apply the additive login-throttle migration before starting the updated backend:

```bash
cd backend
npm run migrate:login-throttle
```

Never rerun the initial schema migration on an initialized database. See `docs/PRODUCTION_READINESS.md` before deploying.

## Running the Application

Run the backend and Electron application in separate terminals.

**Terminal 1 — Backend**

From `backend/`:

```bash
npm run dev
```

Backend URL: `http://127.0.0.1:5000`

**Terminal 2 — Electron Application**

From `frontend/`:

```bash
npm run dev:desktop
```

This starts the Vite development server and launches the Electron desktop application.

Keep both terminals running during development.

## Useful Commands

Run these from their respective `frontend/` or `backend/` directories.

| Command | Purpose |
|---|---|
| `npm run dev` | Start development server |
| `npm run dev:desktop` | Launch Electron application |
| `npm run build` | Build frontend |
| `npm run lint` | Check frontend code |
| `npm start` | Start backend in production mode |
| `npm test` | Run backend unit tests |
| `npm run test:browser` | Run Chrome passkey tests with a virtual authenticator |
| `npm run test:db` | Validate the initial migration and constraints in a temporary in-memory database |
| `npm run test:db:shared` | Read-only schema check against the configured shared database |

## API Endpoints

Base URL: `http://localhost:5000/api`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Backend health check |
| GET | `/health/db` | Database connection check |
| POST | `/auth/register` | Register a new user |
| POST | `/auth/webauthn/authentication/options` | Start passkey sign-in |
| POST | `/auth/webauthn/authentication/verify` | Verify passkey and create a session |
| GET | `/auth/session` | Restore the current session |
| POST | `/auth/webauthn/registration/options` | Start passkey enrollment (session required) |
| POST | `/auth/webauthn/registration/verify` | Save a verified passkey (session required) |
| GET | `/devices` | List registered devices (session required) |
| DELETE | `/devices/:deviceId` | Revoke a device and passkey (session required) |
| POST | `/auth/logout` | Revoke the current session |

Passwords are hashed using Argon2id before storage. Password hashes are never returned in API responses. Passkeys use WebAuthn; private keys stay with the authenticator, while the database stores public credential data. Passkey sign-in issues a session cookie whose token is stored as a hash.

## Database

- PostgreSQL hosted on Neon.
- Native SQL queries using `pg`.
- Initial schema: `backend/database/migrations/001_initial_schema.sql`.
- Ten tables covering users, devices, authentication, MFA, sessions, security events and recovery codes.

The initial migration has already been applied to the shared database. Do not execute it again.

Refer to `docs/DATABASE.md` for the schema and table responsibilities.
Refer to `docs/WEBAUTHN_DEVICE_LIFECYCLE.md` for passkey environment configuration, device lifecycle details and M2 validation commands.

## Team Responsibilities

| Member | Assigned Module |
|---|---|
| Member 1 | Shared Authentication and Session Infrastructure |
| Member 2 | WebAuthn and Device Authentication |
| Member 3 | Email OTP, TOTP and Recovery Codes |
| Member 4 | Security Monitoring |
| Member 5 | Admin Console |

## Git Workflow

- `main` is the stable integration branch.
- Work on assigned feature branches.
- Commit and push changes to your own branch.
- Open a Pull Request against `main`.
- Merge only after review and testing.
- Coordinate shared API and database changes before implementation.

Refer to `docs/TEAM_WORKFLOW.md` for detailed instructions.

## Development Status

**Implemented:**
- React and Electron desktop foundation.
- Express backend and Neon database connection.
- Initial database schema.
- Argon2id password hashing.
- User registration API.
- Duplicate-email handling.
- Password plus device sign-in with a five-minute pending-authentication cookie.
- First-device enrollment only when no active passkey exists.
- Account and IP failed-password throttling.
- WebAuthn passkey sign-in, enrollment and device revocation endpoints.
- Session-cookie validation for protected device routes.

**Pending:**
- Production host, HTTPS, reverse-proxy, secret, and database migration configuration.
- Email OTP and TOTP.
- Security monitoring and risk analysis.
- Admin console and account recovery.
- Local PostgreSQL end-to-end sign-in test run and physical authenticator check.

## Documentation

- `docs/API_CONTRACTS.md` — API specifications.
- `docs/DATABASE.md` — Database schema and responsibilities.
- `docs/WEBAUTHN_DEVICE_LIFECYCLE.md` — WebAuthn configuration and device lifecycle.
- `docs/PRODUCTION_READINESS.md` — required deployment configuration and release checks.
- `docs/TEAM_WORKFLOW.md` — GitHub collaboration guidelines.

**GitHub:** https://github.com/jatin-node/TRIPLE-LOCK

**TRIPLE-LOCK — Secure Authentication. Intelligent Monitoring.**
