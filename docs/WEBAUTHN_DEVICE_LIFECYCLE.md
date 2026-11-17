# WebAuthn Configuration and Device Lifecycle

This guide covers M2's passkey and device behavior. The backend uses `@simplewebauthn/server`; the frontend uses the shared implementation in `frontend/src/services/webauthn.ts`.

## Configuration

Set these values in the local, untracked `backend/.env` file. Never commit `.env` or put database credentials in this guide.

```dotenv
WEBAUTHN_RP_NAME=TRIPLE-LOCK
WEBAUTHN_RP_ID=localhost
WEBAUTHN_ORIGIN=http://localhost:5173
```

- `WEBAUTHN_RP_NAME` is the human-readable name shown by the authenticator.
- `WEBAUTHN_RP_ID` is the relying-party hostname only: no scheme, path, or port. Local development uses `localhost`.
- `WEBAUTHN_ORIGIN` is the exact frontend origin including scheme and port. It must match the browser's origin exactly.
- Use `localhost` consistently. `localhost` and `127.0.0.1` are different WebAuthn origins and must not be mixed.
- Browsers require a secure context. HTTP on `localhost` qualifies for local development; deployed environments must use HTTPS.
- In production, configure an RP ID valid for the application domain and the exact HTTPS frontend origin. Keep RP ID and origin configuration in the deployment secret/configuration store, not frontend code.
- Packaged Electron currently loads a `file://` page. Passkeys require a supported secure origin; the packaged build must be given a suitable origin scheme and verified before enabling WebAuthn there.

After changing backend environment variables, restart the backend. The API derives the allowed origin and RP ID from configuration for both creation and assertion verification.

## Device lifecycle

1. **Enroll:** The user must have an authenticated session before requesting registration options. User identity comes from that session; clients cannot select another account. The server issues a random five-minute challenge and excludes the user's already-registered credentials from the browser options.
2. **Verify and save:** The browser's authenticator requires user verification. The backend validates challenge, origin, RP ID, user verification, and attestation response. It then creates a device and a credential in one database transaction. The credential ID is globally unique; the application stores its public key, counter, transports, device type and backup state. The private key remains with the authenticator.
3. **Use for sign-in:** Authentication options are available without a prior session and request a discoverable credential. A successful assertion is checked against the active user's credential, updates its signature counter/last-used time, and creates a hashed-token session linked to the device.
4. **List:** `GET /api/devices` returns only active devices owned by the current session's user.
5. **Revoke:** `DELETE /api/devices/:deviceId` only revokes an active device belonging to the current user. In a transaction, the backend timestamps device revocation, revokes sessions linked to it, and deletes its passkey credential. The device row remains as a lifecycle/audit record. Repeating deletion or targeting another user's device returns not found.
6. **After revocation:** Authentication rejects the removed credential, and sessions associated with the device are invalid. The user must sign in through another enabled account recovery/sign-in method and enroll a replacement passkey. Do not remove the last usable passkey until an alternative recovery method is available.

Registration and authentication challenges expire after five minutes. Verification locks and consumes a challenge before validating the response, so invalid and duplicate attempts cannot reuse it. Expired, failed, consumed, or replayed challenges are rejected. A duplicate credential is rejected by the unique database constraint and its challenge is still consumed.

## Validation commands

Install dependencies in both `backend` and `frontend`, then run from `backend`:

```text
npm test
npm run test:browser
npm run test:db
```

`npm test` runs route tests, model/database behavior tests, migration integrity checks, and the Chrome browser test. `npm run test:browser` runs Chrome with a CDP virtual authenticator and loads the actual frontend WebAuthn helper. It exercises browser credential creation and assertion, failure/recovery, expired challenges, invalid signatures, challenge replay prevention, discoverable sign-in and the authenticator counter. If the host blocks Chrome access to loopback servers, the test reports a skip; rerun it on a machine that permits localhost access. This virtual-authenticator test does not replace a final check on a physical platform authenticator.

`npm run test:db` creates a temporary in-memory PostgreSQL-compatible database, applies the initial migration to that disposable database, and tests foreign keys, unique credential/challenge/session values, counter constraints and indexes. It does not connect to Neon and does not change the shared database. This local schema replay is isolated validation; it is not a replacement for checking the already-migrated shared database.

`npm run test:db:shared` checks the shared database's catalog in a read-only transaction. Run it only after setting `DATABASE_URL` in the untracked `backend/.env` from the team's secured source. It performs no migration and writes no data. Do not paste credentials into commands, chat, or committed files.
