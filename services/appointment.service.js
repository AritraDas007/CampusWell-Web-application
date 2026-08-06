
import pool from "../config/db.js"; // your Postgres pool

// Create an appointment
export async function createAppointment(user_id, description, appointment_date) {
  const query = `
    INSERT INTO user_appointment (user_id, appointment_description, appointment_date)
    VALUES ($1, $2, $3)
    RETURNING *;
  `;

  const result = await pool.query(query, [user_id, description, appointment_date]);
  return result.rows[0];
}

// Get all appointments for a user
export async function getAppointmentsByUser(user_id) {
  const query = `
    SELECT * FROM user_appointment
    WHERE user_id = $1
    ORDER BY appointment_date ASC;
  `;
  const result = await pool.query(query, [user_id]);
  return result.rows;
}

export const countAppointmentsByUserId = async (user_id) => {
  const result = await pool.query(
    `SELECT COUNT(*) FROM user_appointment WHERE user_id = $1`,
    [user_id]
  );
  return parseInt(result.rows[0].count, 10);
};
// cancle a single appointment by its ID
export async function cancelAppointment(user_id, appointment_id) {
  const query = `
    DELETE FROM user_appointment
    WHERE appointment_id = $1
      AND user_id = $2
      AND appointment_date >= CURRENT_DATE
    RETURNING *;
  `;
  const result = await pool.query(query, [appointment_id, user_id]);
  return result.rows[0]; // will be undefined if not deleted
}

