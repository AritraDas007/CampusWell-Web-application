// services/mood.service.js
import pool from "../config/db.js";

/** Return N active questions in random order (default 5). */
export async function getRandomQuestions(n = 5) {
  const { rows } = await pool.query(
    `
    SELECT id, prompt, opt_a, opt_b, opt_c, opt_d
    FROM mood_questions
    WHERE is_active = TRUE
    ORDER BY random()
    LIMIT $1
    `,
    [n]
  );
  return rows;
}

export async function saveAnswers(userId, score) {
  // 0) If somehow called without a session, don't crash the request
  if (!userId) {
    console.warn("saveAnswers: no userId; skipping persist");
    return { ok: false, reason: "NO_USER" };
  }

  // Ensure numeric score
  const numericScore = Number.isFinite(Number(score)) ? Math.round(Number(score)) : 0;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Insert ONLY user_id + score (no answers column)
    const { rows: [entry] } = await client.query(
      `INSERT INTO mood_entries (user_id, score)
       VALUES ($1, $2)
       RETURNING user_id, score, created_at`,
      [userId, numericScore]
    );

    await client.query("COMMIT");

    // Return what your downstream logic needs
    return {
      ok: true,
      userId: entry.user_id,
      score: entry.score,
      entry, // { user_id, score, created_at }
    };
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("saveAnswers error:", err);
    throw err;
  } finally {
    client.release();
  }
}





const MAP = { A: 1, B: 2, C: 3, D: 4 };

/**
 * answers: { [questionId]: 'A'|'B'|'C'|'D', ... }
 * returns integer score
 */
export function computeScore(answers) {
  if (!answers) return 0;
  let total = 0;
  for (const v of Object.values(answers)) {
    const k = String(v || "").toUpperCase();
    total += MAP[k] ?? 0;
  }
  return total;
}

//Delete old row from mood_entries table
export async function deleteOldEntries() {
  await pool.query(`
    DELETE FROM mood_entries
    WHERE created_at::date < CURRENT_DATE`);
}
