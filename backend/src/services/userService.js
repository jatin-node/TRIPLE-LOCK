
import { hash, Algorithm } from "@node-rs/argon2";
import { createUser, findUserByEmail } from "../models/userModel.js";

const createError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

export const registerUser = async ({ name, email, password }) => {
  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string" ||
    !name.trim() ||
    !email.trim() ||
    !password
  ) {
    throw createError("Name, email and password are required", 400);
  }

  const trimmedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (trimmedName.length > 100) {
    throw createError("Name must be at most 100 characters", 400);
  }
  if (normalizedEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw createError("Enter a valid email address", 400);
  }

  if (password.length < 12) {
    throw createError("Password must be at least 12 characters long", 400);
  }

  const existingUser = await findUserByEmail(normalizedEmail);

  if (existingUser) {
    throw createError("An account with this email already exists", 409);
  }

  const passwordHash = await hash(password, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  const user = await createUser({
    name: trimmedName,
    email: normalizedEmail,
    passwordHash,
  });

  return user;
};
