import pool from "../config/db.js"; // your PostgreSQL pool connection

export async function addUserProfile(user_id, first_name, last_name, date_of_birth, phone_number) {
  // Check if profile exists
  const res = await pool.query(
    `SELECT * FROM user_profiles WHERE user_id = $1`,
    [user_id]
  );

  if (res.rows.length > 0) {
    // Update existing profile
    await pool.query(
      `UPDATE user_profiles
       SET first_name = $1, last_name = $2, date_of_birth = $3, phone_number = $4, updated_at = NOW()
       WHERE user_id = $5`,
      [first_name, last_name, date_of_birth, phone_number, user_id]
    );
  } else {
    // Insert new profile
    await pool.query(
      `INSERT INTO user_profiles (user_id, first_name, last_name, date_of_birth, phone_number)
       VALUES ($1, $2, $3, $4, $5)`,
      [user_id, first_name, last_name, date_of_birth, phone_number]
    );
  }
}

export async function getProfileByUserId(user_id) {
  const res = await pool.query(
    `SELECT * FROM user_profiles WHERE user_id = $1`,
    [user_id]
  );
  return res.rows[0]; // undefined if not found
}

export async function updateUserProfile(user_id, first_name, last_name, date_of_birth, phone_number) {
  return await pool.query(
    `UPDATE user_profiles
     SET first_name = $1, last_name = $2, date_of_birth = $3, phone_number = $4, updated_at = NOW()
     WHERE user_id = $5`,
    [first_name, last_name, date_of_birth, phone_number, user_id]
  );
}
