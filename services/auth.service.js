import pool from "../config/db.js";
import bcrypt from "bcrypt";

export async function hashPassword(password) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

export async function registerUser(email, password) {
  const password_hash = await hashPassword(password);
  await pool.query(
    "INSERT INTO users (email, password_hash) VALUES ($1, $2)",
    [email, password_hash]
  );
}

export async function findUserByEmail(email) {
  const { rows } = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
  return rows[0] || null;
}

export async function verifyLogin(email, password) {
  const { rows } = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
  const user = rows[0];
  if (!user) return null;

  const valid = await bcrypt.compare(password, user.password_hash);
  return valid ? user : null;
}
