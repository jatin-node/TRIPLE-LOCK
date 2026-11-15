
import { hash, Algorithm } from "@node-rs/argon2";
import { createUser, findUserByEmail } from "../models/userModel.js";

const createError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

export const registerUser = async ({ name, email, password }) => {
  // Validate input
  if (!name || !email || !password) {
    throw createError("Name, email and password are required", 400);
  }

  const trimmedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (!trimmedName) {
    throw createError("Name cannot be empty", 400);
  }

  if (password.length < 12) {
    throw createError("Password must be at least 12 characters long", 400);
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
