# Team Workflow

This document defines the GitHub collaboration workflow for TRIPLE-LOCK.

All five members must follow the same branching, coding and integration conventions.

## 1. Main Branch

`main` is the stable integration branch.

Rules:
- Do not directly push feature development to `main`.
- All module changes must be submitted through Pull Requests.
- Test changes before requesting a merge.
- Keep the main branch buildable.

## 2. Branch Ownership

| Member | Module | Branch |
|---|---|---|
| Member 1 | Authentication, Session and Platform Integration | `main` |
| Member 2 | WebAuthn and Device Authentication | `feature/webauthn-device-auth` |
| Member 3 | Email OTP, TOTP and Recovery Codes | `feature/additional-mfa` |
| Member 4 | Security Monitoring | `feature/security-monitoring` |
| Member 5 | Admin Console | `feature/admin-console` |

The integration lead coordinates shared changes and reviews incoming Pull Requests.

Each module owner should commit their work only to their assigned feature branch.

## 3. Clone the Repository

```bash
git clone https://github.com/jatin-node/TRIPLE-LOCK.git

cd TRIPLE-LOCK
```

Install dependencies separately:

```bash
cd frontend
npm install
```

```bash
cd ../backend
npm install
```

Configure local environment variables using the provided `.env.example` files.

## 4. Create or Switch to Your Branch

Fetch the latest repository changes:

```bash
git fetch origin
```

Create a feature branch:

```bash
git switch -c feature/webauthn-device-auth
```

Replace the branch name with your assigned branch.

If your branch already exists remotely:

```bash
git switch --track origin/feature/webauthn-device-auth
```

## 5. Sync With Main

Before starting new work:

```bash
git fetch origin
git merge origin/main
```

Resolve any merge conflicts before continuing.

Do not force-push shared branches.

## 6. Commit Your Changes

Check modified files:

```bash
git status
```

Stage your changes:

```bash
git add .
```

Commit:

```bash
git commit -m "Add device authentication module"
```

Use meaningful commit messages describing the actual changes.

## 7. Push Your Branch

```bash
git push -u origin feature/webauthn-device-auth
```

For subsequent pushes:

```bash
git push
```

## 8. Create a Pull Request

On GitHub:

1. Open the TRIPLE-LOCK repository.
2. Select your pushed feature branch.
3. Click **Compare & pull request**.
4. Set the base branch to `main`.
5. Describe the implemented functionality.
6. Mention any database or API changes.
7. Submit the Pull Request.
8. Wait for review and approval before merging.

## 9. Pull Request Guidelines

Every Pull Request should include:

- Module or feature implemented.
- Files changed.
- API endpoints added or modified.
- Database schema changes, if any.
- Testing performed.
- Known limitations or pending work.

Keep Pull Requests focused on the assigned module.

## 10. Coding Conventions

### Frontend
- Use React with TypeScript.
- Use reusable components.
- Use the shared Axios client in `services/api.ts`.
- Use `services/apiError.ts` for user-friendly API errors.
- Avoid duplicating API configuration.
- Preserve the established UI design unless a change is agreed upon.

### Backend
- Use JavaScript ES Modules.
- Keep routes, controllers, services and models separate.
- Use parameterized SQL queries.
- Keep database operations in models.
- Keep business logic in services.
- Never expose internal errors or sensitive information to users.

### Database
- Use PostgreSQL and native SQL through `pg`.
- Coordinate changes to shared tables.
- Add new numbered SQL migration files.
- Never overwrite the already-applied initial migration.

## 11. Security and Repository Rules

Never commit:

- `.env` files.
- Database passwords or connection strings.
- API secrets or private keys.
- `node_modules/`.
- Build output or unnecessary generated files.

Never store plaintext passwords, OTPs, recovery codes or session tokens.

## 12. Integration Process

The integration lead is responsible for:

1. Reviewing incoming Pull Requests.
2. Checking API and database compatibility.
3. Resolving cross-module conflicts.
4. Running relevant builds and tests.
5. Merging approved changes into `main`.
6. Keeping the integrated application functional.

All members must coordinate changes to shared APIs, database tables and authentication flows before implementation.
