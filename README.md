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
| Device Authentication | WebAuthn passkeys (`@simplewebauthn/server`) |

## Project Structure

```text
TRIPLE-LOCK/
│
├── backend/
│   ├── database/       # SQL migrations and database schema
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
FRONTEND_URL=http://127.0.0.1:5173
DATABASE_URL=YOUR_NEON_CONNECTION_STRING
```

`FRONTEND_URL` must match the address serving the frontend, including its port. The Vite development server normally uses port `5173`; if it starts on another port, update `FRONTEND_URL` to that origin and restart the backend.

**Frontend:**

```cmd
cd frontend
copy .env.example .env
```

Configure `frontend/.env`:

```env
VITE_API_BASE_URL=http://127.0.0.1:5000/api
```

Never commit actual `.env` files or expose database credentials.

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

## API Endpoints

Base URL: `http://127.0.0.1:5000/api`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Backend health check |
| GET | `/health/db` | Database connection check |
| POST | `/auth/register` | Register a new user |
| POST | `/auth/login` | Verify password and begin MFA or MFA enrollment |
| POST | `/auth/complete` | Finish verified login and set a secure session cookie |
| POST | `/auth/device/register/options` | Create WebAuthn enrollment options after password verification |
| POST | `/auth/device/register/verify` | Verify and save a device passkey |
| POST | `/auth/device/authenticate/options` | Create options for device verification during MFA login |
| POST | `/auth/device/authenticate/verify` | Verify a device passkey during MFA login |
| POST | `/auth/device/passwordless/options` | Start passwordless device sign-in using the account email |
| GET | `/auth/me` | Return the current signed-in user |
| POST | `/auth/logout` | Revoke the current session |
| POST | `/mfa/email-otp/send` | Send an email verification code for an active authentication transaction |
| POST | `/mfa/email-otp/verify` | Verify an email code |
| POST | `/mfa/totp/enroll` | Begin authenticator app enrollment |
| POST | `/mfa/totp/enroll/verify` | Verify and enable TOTP |
| POST | `/mfa/totp/verify` | Verify TOTP during login |
| POST | `/mfa/recovery/verify` | Consume a one-time recovery code during login |

Passwords are hashed using Argon2id before storage. Password hashes are never returned in API responses.

### Device PIN and Passkeys

Users can register a device passkey during MFA setup, then use **Device PIN or biometrics** as an MFA factor or as a passwordless sign-in option. The browser and operating system handle the device verification prompt; TRIPLE-LOCK never collects or stores the device PIN, fingerprint, or face data. Device verification requires a supported browser and a secure context such as `localhost` or `127.0.0.1` during local development.

## Database

- PostgreSQL hosted on Neon.
- Native SQL queries using `pg`.
- Initial schema: `backend/database/migrations/001_initial_schema.sql`.
- Ten tables covering users, devices, authentication, MFA, sessions, security events and recovery codes.

The initial migration has already been applied to the shared database. Do not execute it again.

Refer to `docs/DATABASE.md` for the schema and table responsibilities.

## Team Responsibilities

| Member | Assigned Module |
|---|---|
| Member 1 | Platform and Integration |
| Member 2 | Device Authentication |
| Member 3 | Additional MFA |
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
- Login and session management with transaction-bound MFA enrollment and verification.
- Email OTP registration and login verification, RFC 6238 TOTP, replay protection and recovery codes.
- WebAuthn device passkey enrollment, device PIN/biometric verification and passwordless device sign-in.

**Pending:**
- Security monitoring and risk analysis.
- Admin console and account recovery.
- Jatin's review and merge/integration of the Member 3 branch.
- End-to-end MFA testing after working database and Resend credentials are available.
- Complete integration and security testing across the application.

## Documentation

- `docs/API_CONTRACTS.md` — API specifications.
- `docs/DATABASE.md` — Database schema and responsibilities.
- `docs/TEAM_WORKFLOW.md` — GitHub collaboration guidelines.

**GitHub:** https://github.com/jatin-node/TRIPLE-LOCK

**TRIPLE-LOCK — Secure Authentication. Intelligent Monitoring.**
