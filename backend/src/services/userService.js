
import { hash, verify, Algorithm } from "@node-rs/argon2";
import { createUser, findUserByEmail, getActiveCredentialCount } from "../models/userModel.js";
import { createPasswordLoginTransaction } from "../models/webauthnModel.js";
import { withLoginThrottle } from "../utils/loginThrottle.js";

const ARGON_OPTIONS = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };
const INVALID_LOGIN = "Invalid email or password";
let dummyPasswordHash;
const getDummyPasswordHash = async () =>
  (dummyPasswordHash ??= await hash("TRIPLE-LOCK timing equalizer", ARGON_OPTIONS));

const createError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

export const registerUser = async ({ name, email, password }) => {
  if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string") {
    throw createError("Name, email and password are required", 400);
  }

  const trimmedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (!trimmedName) {
    throw createError("Name cannot be empty", 400);
  }
  if (trimmedName.length > 100) throw createError("Name must be 100 characters or fewer", 400);
  if (normalizedEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw createError("Enter a valid email address", 400);
  }

  if (password.length < 12 || password.length > 1024) {
    throw createError("Password must be between 12 and 1024 characters", 400);
  }

  // Check whether the email is already registered
  const existingUser = await findUserByEmail(normalizedEmail);

  if (existingUser) {
    throw createError("An account with this email already exists", 409);
  }

  // Hash password using Argon2id
  const passwordHash = await hash(password, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  // Store the user in PostgreSQL
  const user = await createUser({
    name: trimmedName,
    email: normalizedEmail,
    passwordHash,
  });

  return user;
};

export const beginPasswordLogin = async ({ email, password, req }) => {
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    throw createError("Email and password are required", 400);
  }
  if (email.length > 255 || password.length > 1024) throw createError(INVALID_LOGIN, 401);

  const normalizedEmail = email.trim().toLowerCase();
  const ip = req.ip || "unknown";
  const outcome = await withLoginThrottle({ email: normalizedEmail, ip }, async ({
    client,
    recordFailure,
    clearAccountFailures,
    clearEmptyIpBucket,
  }) => {
    const user = await findUserByEmail(normalizedEmail, client);
    let validPassword = false;
    try {
      validPassword = await verify(user?.password_hash || await getDummyPasswordHash(), password);
    } catch {
      validPassword = false;
    }
    if (!user || !validPassword) {
      await recordFailure();
      return { failure: { message: INVALID_LOGIN, statusCode: 401 } };
    }
    if (user.status !== "ACTIVE") {
      return { failure: { message: "This account is suspended. Contact an administrator.", statusCode: 403 } };
    }

    await clearAccountFailures();
    await clearEmptyIpBucket();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    const transaction = await createPasswordLoginTransaction({
      userId: user.id,
      expiresAt,
      ipAddress: req.ip || null,
      userAgent: (req.get("user-agent") || "").slice(0, 1000),
      client,
    });
    const credentialCount = await getActiveCredentialCount(user.id, client);
    return {
      value: {
        transaction,
        nextStep: credentialCount > 0 ? "DEVICE_VERIFICATION" : "DEVICE_ENROLLMENT",
        user: { id: user.id, name: user.name, email: user.email },
      },
    };
  });
  if (outcome.failure) throw createError(outcome.failure.message, outcome.failure.statusCode);
  return outcome.value;
};
