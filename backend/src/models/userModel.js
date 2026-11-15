import pool from "../config/database.js";

export const findUserByEmail = async (email) => {
  const result = await pool.query(
    `SELECT *
     FROM users
     WHERE email = LOWER($1)`,
    [email.trim()]
  );

  return result.rows[0] || null;
};

export const findUserById = async (id) => {
  const result = await pool.query(
    `SELECT
       id, name, email, role, status,
       email_verified_at, created_at, updated_at
     FROM users
     WHERE id = $1`,
    [id]
  );

  return result.rows[0] || null;
};

export const createUser = async ({ name, email, passwordHash }) => {
  const result = await pool.query(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING
       id, name, email, role, status,
       email_verified_at, created_at, updated_at`,
    [name.trim(), email.trim().toLowerCase(), passwordHash]
  );

  return result.rows[0];
};