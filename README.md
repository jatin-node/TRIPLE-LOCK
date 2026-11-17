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

```powershell
cd backend
Copy-Item .env.example .env
```

On macOS or Linux:

```bash
cd backend
cp .env.example .env
```

Configure `backend/.env`:

```env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
DATABASE_URL=YOUR_NEON_CONNECTION_STRING
```

**Frontend:**

```powershell
cd frontend
Copy-Item .env.example .env
```

On macOS or Linux:

```bash
cd frontend
cp .env.example .env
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

The source uses cross-platform Node.js, React, and Electron APIs, but this repository does not yet include an Electron installer/packaging configuration or a Windows/macOS/Linux CI matrix. The frontend build produces relative asset paths for Electron's packaged `file://` window, but producing and validating installers still requires a packaging tool and builds on each target OS.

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

The current frontend uses `/auth/register`, `/auth/login`, `/auth/complete`, and the `/mfa/*` email/TOTP/recovery verification routes.

The backend also exposes:

- Authentication session APIs: `/auth/me`, `/auth/session`, `/auth/logout`, `/auth/logout-all`.
- MFA management: `/mfa/methods`, `DELETE /mfa/:type`, `/mfa/recovery/regenerate`.
- Account APIs: `/users/me`, `/users/me/password`, `/users/forgot-password`, `/users/reset-password`.
- Device APIs: `/devices/*`.
- Security APIs: `/security/events`, `/security/risk`, `/security/login-history`, `/security/alerts`, `/security/step-up`.
- Passkey APIs: `/webauthn/*`.
- Health/system APIs: `/health`, `/health/db`, `/system/version`.

The account, device, security, and passkey endpoints are currently backend-only; the frontend has no screens wired to them yet. See [docs/API_CONTRACTS.md](docs/API_CONTRACTS.md) for methods, authentication requirements, and payloads.

Passwords are hashed using Argon2id before storage. Password hashes are never returned in API responses.

## Database

- PostgreSQL hosted on Neon.
- Native SQL queries using `pg`.
- Initial schema: `backend/database/migrations/001_initial_schema.sql`.
- Ten tables covering users, devices, authentication, MFA, sessions, security events and recovery codes.

The initial migration has already been applied to the shared database. Do not execute it again.
Migration `002_backend_completion.sql` adds the schema required for password-reset tokens and TOTP replay protection. Confirm with the database owner whether it has been applied before using those flows.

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
- Initial database schema and additive backend-completion migration.
- Argon2id password hashing.
- User registration and email verification APIs.
- Login, session management, transaction-bound MFA enrollment/verification, email OTP, RFC 6238 TOTP, and recovery-code APIs.
- Backend account, device, security-monitoring, and WebAuthn/passkey APIs.
- Frontend registration, login, and email/TOTP MFA flows.

**Pending:**
- Frontend screens and integration for account/profile, device, security-monitoring, MFA-management, and passkey APIs.
- Browser-side WebAuthn/passkey flow integration.
- Admin console APIs and UI.
- End-to-end testing against a configured database, email provider, and authenticator/passkey devices.

## Documentation

- `docs/API_CONTRACTS.md` — API specifications.
- `docs/DATABASE.md` — Database schema and responsibilities.
- `docs/TEAM_WORKFLOW.md` — GitHub collaboration guidelines.

**GitHub:** https://github.com/jatin-node/TRIPLE-LOCK

**TRIPLE-LOCK — Secure Authentication. Intelligent Monitoring.**
