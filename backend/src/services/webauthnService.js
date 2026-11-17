import { createHash, randomBytes } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import {
  createChallenge,
  createChallengeForTransaction,
  getCredentialById,
  getPendingChallenge,
  getUserCredentials,
  saveCredential,
  updateCredentialUse,
  completeChallenge,
  completeAuthenticationTransaction,
  completeRegistrationTransaction,
  failWebAuthnTransaction,
  withTransaction,
} from "../models/webauthnModel.js";
import { createSession } from "../models/sessionModel.js";

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const createError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

const getRpConfig = () => {
  const rpID = process.env.WEBAUTHN_RP_ID || "localhost";
  const origin = process.env.WEBAUTHN_ORIGIN || "http://localhost:5173";
  const rpName = process.env.WEBAUTHN_RP_NAME || "TRIPLE-LOCK";
  return { rpID, origin, rpName };
};

const getChallengeFromResponse = (response) => {
  const encodedClientData = response?.response?.clientDataJSON;
  if (typeof encodedClientData !== "string" || encodedClientData.length > 16384) {
    throw createError("Invalid WebAuthn response", 400);
  }

  try {
    const clientData = JSON.parse(
      Buffer.from(encodedClientData, "base64url").toString("utf8")
    );
    if (
      typeof clientData.challenge !== "string" ||
      clientData.challenge.length < 16 ||
      clientData.challenge.length > 128
    ) {
      throw new Error("Missing challenge");
    }
    return clientData.challenge;
  } catch {
    throw createError("Invalid WebAuthn response", 400);
  }
};

const asCredential = (row) => ({
  id: row.credential_id,
  publicKey: new Uint8Array(row.public_key),
  counter: Number(row.sign_count),
  transports: row.transports || [],
});

const normalizeTransports = (value) => {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => typeof item === "string" && item.length <= 32)
    .slice(0, 8);
};

const requestDetails = (req) => ({
  ipAddress: req.ip || null,
  userAgent: (req.get("user-agent") || "").slice(0, 1000),
});

export const createRegistrationOptions = async (user, { authTransactionId, firstDeviceOnly = false } = {}) => {
  const { rpID, rpName } = getRpConfig();
  const credentials = await getUserCredentials(user.id);
  if (firstDeviceOnly && credentials.length > 0) {
    throw createError("Verify with your registered passkey to continue", 403);
  }
  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userID: Buffer.from(user.id.replaceAll("-", ""), "hex"),
    userName: user.email,
    userDisplayName: user.name,
    attestationType: "none",
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "required",
    },
    excludeCredentials: credentials.map((credential) => ({
      id: credential.credential_id,
      transports: credential.transports || [],
    })),
  });

  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);
  if (authTransactionId) {
    await createChallengeForTransaction({
      authTransactionId,
      userId: user.id,
      purpose: "REGISTRATION",
      challenge: options.challenge,
      expiresAt,
    });
  } else {
    await createChallenge({
      userId: user.id,
      purpose: "REGISTRATION",
      challenge: options.challenge,
      expiresAt,
    });
  }
  return options;
};

export const verifyRegistration = async ({ user, response, deviceName, req, completeLogin = false, authTransactionId, firstDeviceOnly = false }) => {
  if (firstDeviceOnly && (await getUserCredentials(user.id)).length > 0) {
    throw createError("Verify with your registered passkey to continue", 403);
  }
  const challenge = getChallengeFromResponse(response);
  const { rpID, origin } = getRpConfig();
  const cleanName =
    typeof deviceName === "string" && deviceName.trim()
      ? deviceName.trim().slice(0, 150)
      : "Passkey device";
  const details = requestDetails(req);
  const result = await withTransaction(async (client) => {
    const pendingChallenge = await getPendingChallenge(client, {
        challenge,
        userId: user.id,
        purpose: "REGISTRATION",
      });
    if (!pendingChallenge) {
      return {
        failure: {
          message: "The registration challenge is expired, invalid or already used",
          statusCode: 400,
        },
      };
    }
    if (authTransactionId && pendingChallenge.auth_transaction_id !== authTransactionId) {
      await failWebAuthnTransaction(client, authTransactionId);
      return { failure: { message: "Your sign-in attempt is invalid or expired. Please sign in again.", statusCode: 401 } };
    }

    if (firstDeviceOnly) {
      // Serialize first-device enrollment attempts for an account so only the
      // first concurrent password-authenticated request can establish trust.
      await client.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [user.id]);
      const existingCredentials = await getUserCredentials(user.id, client);
      if (existingCredentials.length > 0) {
        await completeChallenge(client, pendingChallenge.id);
        await failWebAuthnTransaction(client, pendingChallenge.auth_transaction_id);
        return {
          failure: {
            message: "Verify with your registered passkey to continue",
            statusCode: 403,
          },
        };
      }
    }

    // Consume before verification so even invalid responses cannot retry the nonce.
    await completeChallenge(client, pendingChallenge.id);
    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: pendingChallenge.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
      });
    } catch {
      await failWebAuthnTransaction(client, pendingChallenge.auth_transaction_id);
      return {
        failure: { message: "The passkey could not be verified", statusCode: 400 },
      };
    }
    if (!verification.verified || !verification.registrationInfo) {
      await failWebAuthnTransaction(client, pendingChallenge.auth_transaction_id);
      return {
        failure: { message: "The passkey could not be verified", statusCode: 400 },
      };
    }

    const { registrationInfo } = verification;
    const credential = registrationInfo.credential;
    await client.query("SAVEPOINT save_passkey");
    let device;
    try {
      device = await saveCredential(client, {
        userId: user.id,
        deviceName: cleanName,
        deviceType: "WEBAUTHN",
        platform: "WebAuthn",
        ipAddress: details.ipAddress,
        credentialId: credential.id,
        publicKey: credential.publicKey,
        signCount: credential.counter,
        transports: normalizeTransports(credential.transports),
        credentialDeviceType: registrationInfo.credentialDeviceType,
        backedUp: registrationInfo.credentialBackedUp,
      });
      await client.query("RELEASE SAVEPOINT save_passkey");
    } catch (error) {
      if (error.code !== "23505") throw error;
      await client.query("ROLLBACK TO SAVEPOINT save_passkey");
      await client.query("RELEASE SAVEPOINT save_passkey");
      await failWebAuthnTransaction(client, pendingChallenge.auth_transaction_id);
      return {
        failure: { message: "This passkey is already registered", statusCode: 409 },
      };
    }

      await completeRegistrationTransaction(
        client,
        pendingChallenge.auth_transaction_id,
        user.id,
        device.id
      );
    if (!completeLogin) return { device };

    const token = randomBytes(32).toString("base64url");
    const sessionExpiresAt = new Date(Date.now() + SESSION_TTL_MS);
    const session = await createSession({
      client,
      userId: user.id,
      deviceId: device.id,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: sessionExpiresAt,
      ipAddress: details.ipAddress,
      userAgent: details.userAgent,
      authTransactionId: pendingChallenge.auth_transaction_id,
    });
    return { device, token, expiresAt: session.expires_at };
  });

  if (result.failure) {
    throw createError(result.failure.message, result.failure.statusCode);
  }
  return completeLogin ? result : result.device;
};

export const createAuthenticationOptions = async ({ userId, authTransactionId } = {}) => {
  const { rpID } = getRpConfig();
  const credentials = userId ? await getUserCredentials(userId) : [];
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "required",
    ...(userId ? {
      allowCredentials: credentials.map((credential) => ({
        id: credential.credential_id,
        transports: credential.transports || [],
      })),
    } : {}),
  });

  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);
  if (authTransactionId && userId) {
    await createChallengeForTransaction({
      authTransactionId,
      userId,
      purpose: "AUTHENTICATION",
      challenge: options.challenge,
      expiresAt,
    });
    return { options, authTransactionId };
  }
  const anonymousTransactionId = await createChallenge({
    userId: null,
    purpose: "AUTHENTICATION",
    challenge: options.challenge,
    expiresAt,
  });
  return { options, authTransactionId: anonymousTransactionId };
};

export const verifyAuthentication = async ({ response, req, userId: expectedUserId, authTransactionId: expectedTransactionId }) => {
  const challenge = getChallengeFromResponse(response);
  const hasCredentialId =
    typeof response?.id === "string" && response.id.length > 0 && response.id.length <= 2048;
  const { rpID, origin } = getRpConfig();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const details = requestDetails(req);
  const result = await withTransaction(async (client) => {
    const pendingChallenge = await getPendingChallenge(client, {
      challenge,
      userId: expectedUserId || null,
      purpose: "AUTHENTICATION",
    });
    if (!pendingChallenge) {
      return {
        failure: {
          message: expectedTransactionId
            ? "Your sign-in attempt has expired. Please sign in again."
            : "The authentication challenge is expired, invalid or already used",
          statusCode: expectedTransactionId ? 401 : 400,
        },
      };
    }
    if (expectedTransactionId && pendingChallenge.auth_transaction_id !== expectedTransactionId) {
      await failWebAuthnTransaction(client, expectedTransactionId);
      return { failure: { message: "Your sign-in attempt is invalid or expired. Please sign in again.", statusCode: 401 } };
    }

    // Consume the challenge before inspecting the response so it is single-use
    // even when the credential or signature is invalid.
    await completeChallenge(client, pendingChallenge.id);
    const credentialRow = hasCredentialId
      ? await getCredentialById(response.id, client)
      : null;
    if (!credentialRow) {
      await failWebAuthnTransaction(client, pendingChallenge.auth_transaction_id);
      return {
        failure: { message: "The passkey could not be verified", statusCode: 401 },
      };
    }
    if (expectedUserId && credentialRow.user_id !== expectedUserId) {
      await failWebAuthnTransaction(client, pendingChallenge.auth_transaction_id);
      return { failure: { message: "The passkey could not be verified", statusCode: 401 } };
    }

    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: pendingChallenge.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
        credential: asCredential(credentialRow),
      });
    } catch {
      await failWebAuthnTransaction(client, pendingChallenge.auth_transaction_id);
      return {
        failure: { message: "The passkey could not be verified", statusCode: 401 },
      };
    }
    if (!verification.verified) {
      await failWebAuthnTransaction(client, pendingChallenge.auth_transaction_id);
      return {
        failure: { message: "The passkey could not be verified", statusCode: 401 },
      };
    }

    const updatedCredential = await updateCredentialUse(client, {
      credentialId: credentialRow.credential_id,
      signCount: verification.authenticationInfo.newCounter,
      userId: credentialRow.user_id,
    });
    if (!updatedCredential) {
      await failWebAuthnTransaction(client, pendingChallenge.auth_transaction_id);
      return {
        failure: { message: "This passkey is no longer active", statusCode: 401 },
      };
    }

    await completeAuthenticationTransaction(
      client,
      pendingChallenge.auth_transaction_id,
      credentialRow.user_id,
      credentialRow.device_id
    );

    const session = await createSession({
      client,
      userId: credentialRow.user_id,
      deviceId: credentialRow.device_id,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt,
      ipAddress: details.ipAddress,
      userAgent: details.userAgent,
      authTransactionId: pendingChallenge.auth_transaction_id,
    });
    return { session, credentialRow };
  });

  if (result.failure) {
    throw createError(result.failure.message, result.failure.statusCode);
  }

  return {
    token,
    expiresAt: result.session.expires_at,
    user: {
      id: result.credentialRow.user_id,
      name: result.credentialRow.name,
      email: result.credentialRow.email,
    },
  };
};
