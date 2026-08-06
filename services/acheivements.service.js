// services/achievements.service.js
import pool from "../config/db.js";

export async function listAll(userId) {
  const uid = Number(userId ?? 0);
  const { rows } = await pool.query(
    `
    SELECT
      a.id, a.code, a.name, a.short_description, a.description,
      a.points, a.category, a.difficulty, a.icon,
      COALESCE(a.reward_type, 'pts')         AS reward_type,
      COALESCE(a.reward_value, a.points)     AS reward_value,
      (ua.user_id IS NOT NULL)               AS unlocked
    FROM achievements a
    LEFT JOIN user_achievements ua
      ON ua.achievement_id = a.id
     AND ua.user_id = $1
    ORDER BY a.points DESC, a.name ASC
    `,
    [uid]
  );
  return rows;
}

export async function findById(id, userId) {
  const uid = Number(userId ?? 0);
  const { rows } = await pool.query(
    `
    SELECT
      a.id, a.code, a.name, a.short_description, a.description,
      a.points, a.category, a.difficulty, a.icon,
      COALESCE(a.reward_type, 'pts')         AS reward_type,
      COALESCE(a.reward_value, a.points)     AS reward_value,
      (ua.user_id IS NOT NULL)               AS unlocked
    FROM achievements a
    LEFT JOIN user_achievements ua
      ON ua.achievement_id = a.id
     AND ua.user_id = $2
    WHERE a.id = $1
    `,
    [id, uid]
  );
  return rows[0] || null;
}
