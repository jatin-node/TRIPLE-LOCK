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

Passwords are hashed using Argon2id before storage. Password hashes are never returned in API responses.

## Database

- PostgreSQL hosted on Neon.
- Native SQL queries using `pg`.
- Initial schema: `backend/database/migrations/001_initial_schema.sql`.
- Security monitoring schema: `backend/database/migrations/002_security_monitoring.sql`.
- Ten tables covering users, devices, authentication, MFA, sessions, security events and recovery codes.
- Phase 2 risk engine: settings/profile models, feature builder, explainable rules,
  mock geo adapter, risk scoring, and unit tests under `backend/tests/security/`.
- Phase 3 anomaly detection: baseline updater, seeded pure-JS Isolation Forest,
  synthetic attack data, anomaly scoring, and detection-quality tests.

The current Neon role is read/write only on the existing schema, so the
compatibility implementation uses existing tables: login history comes from
`auth_transactions`, risk events and IP block events use `security_events`,
and Phase 2 settings use code defaults. It does not create or alter tables.

The initial migration has already been applied to the shared database. Do not execute it again.

For local development with the shared Neon database, copy the Neon environment
template and replace its password placeholder:

```cmd
cd backend
copy .env.local.example .env
```

The repository also includes [docker-compose.yml](docker-compose.yml) for an
optional local PostgreSQL database. The remote Neon database must already have
the numbered migrations applied by a database owner or administrator.

Run the backend tests from `backend/` with:

```cmd
npm test
```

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

**Pending:**
- Login and session management.
- WebAuthn and device authentication.
- Email OTP and TOTP.
- Risk analysis and rule engine (Phase 2).
- Admin console and account recovery.
- Complete integration and security testing.

## Documentation

- `docs/API_CONTRACTS.md` — API specifications.
- `docs/DATABASE.md` — Database schema and responsibilities.
- `docs/TEAM_WORKFLOW.md` — GitHub collaboration guidelines.

**GitHub:** https://github.com/jatin-node/TRIPLE-LOCK

**TRIPLE-LOCK — Secure Authentication. Intelligent Monitoring.**