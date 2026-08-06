// services/achievement.unlocks.service.js
import pool from "../config/db.js";
import { computeAccountAge } from "./account.service.js";
import { computeLoginStreak } from "./streaks.service.js";

/** Insert achievement by code once for this user */
async function awardOnce(userId, code) {
  const { rows } = await pool.query(`SELECT id FROM achievements WHERE code = $1`, [code]);
  if (rows.length === 0) return { ok: false, reason: `ACH_NOT_FOUND:${code}` };
  const achId = rows[0].id;

  await pool.query(
    `INSERT INTO user_achievements (user_id, achievement_id)
     SELECT $1, $2
     WHERE NOT EXISTS (
       SELECT 1 FROM user_achievements WHERE user_id = $1 AND achievement_id = $2
     )`,
    [userId, achId]
  );
  console.log(`[UNLOCK] user:${userId} -> ${code}`);
  return { ok: true, code };
}

async function tableExists(name) {
  const { rows } = await pool.query(`SELECT to_regclass($1) AS t`, [`public.${name}`]);
  return !!rows[0]?.t;
}

/* -------- ACCOUNT AGE -------- */
export async function unlockAccountAge(userId) {
  if (!userId) return { ok: false };
  const { days } = await computeAccountAge(userId);

  // Set 0 if you want "Day 1" to unlock IMMEDIATELY on signup day.
  const plan = [
    { minDays: 0,   code: "ACCOUNT_1_DAY" },
    { minDays: 7,   code: "ACCOUNT_7_DAYS" },
    { minDays: 30,  code: "ACCOUNT_30_DAYS" },
    { minDays: 180, code: "ACCOUNT_180_DAYS" },
    { minDays: 365, code: "ACCOUNT_1_YEAR" },
  ];

  const awarded = [];
  for (const p of plan) {
    if (days >= p.minDays) {
      const r = await awardOnce(userId, p.code);
      if (r.ok) awarded.push(p.code);
    }
  }
  return { ok: true, awarded };
}

/* -------- MOOD ENTRIES -------- */
export async function unlockMoodEntries(userId) {
  if (!userId) return { ok: false };
  // If you also have a "moods" table in some branches, add a tableExists() check and fallback.
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS days FROM (
       SELECT DISTINCT (created_at AT TIME ZONE 'Australia/Sydney')::date
       FROM mood_entries WHERE user_id = $1
     ) x`,
    [userId]
  );
  const days = rows[0]?.days ?? 0;

  const plan = [
    { minDays: 1,  code: "MOOD_FIRST" },
    { minDays: 3,  code: "MOOD_3_DAYS" },
    { minDays: 7,  code: "MOOD_7_DAYS" },
    { minDays: 30, code: "MOOD_30_DAYS" },
  ];

  const awarded = [];
  for (const p of plan) {
    if (days >= p.minDays) {
      const r = await awardOnce(userId, p.code);
      if (r.ok) awarded.push(p.code);
    }
  }
  return { ok: true, awarded };
}

/* -------- LOGIN STREAK -------- */
export async function unlockLoginStreak(userId) {
  if (!userId) return { ok: false };
  if (!(await tableExists("login_events"))) return { ok: true, awarded: [], skipped: "no_login_events" };

  const { current } = await computeLoginStreak(userId);
  const plan = [
    { min: 1, code: "LOGIN_FIRST" },
    { min: 3, code: "STREAK_3" },
    { min: 7, code: "STREAK_7" },
    { min: 30, code: "STREAK_30" },
  ];

  const awarded = [];
  for (const p of plan) {
    if (current >= p.min) {
      const r = await awardOnce(userId, p.code);
      if (r.ok) awarded.push(p.code);
    }
  }
  return { ok: true, awarded };
}

/* -------- PROFILE -------- */
export async function unlockProfileMilestones(userId) {
  if (!userId) return { ok: false };
  if (!(await tableExists("user_profiles"))) return { ok: true, awarded: [], skipped: "no_user_profiles" };

  const { rows } = await pool.query(
    `SELECT first_name, last_name, date_of_birth, phone_number, created_at, updated_at
       FROM user_profiles
      WHERE user_id = $1`,
    [userId]
  );
  if (rows.length === 0) return { ok: true, awarded: [] };

  const p = rows[0];
  const filled = [p.first_name, p.last_name, p.date_of_birth, p.phone_number].filter(Boolean).length;

  const plan = [
    { minFilled: 1, code: "PROFILE_STARTED" },
    { minFilled: 3, code: "PROFILE_CORE" },
    { minFilled: 4, code: "PROFILE_COMPLETE" },
  ];

  const awarded = [];
  for (const step of plan) {
    if (filled >= step.minFilled) {
      const r = await awardOnce(userId, step.code);
      if (r.ok) awarded.push(step.code);
    }
  }

  if (p.updated_at && p.created_at && p.updated_at > p.created_at) {
    const r = await awardOnce(userId, "PROFILE_EDITED");
    if (r.ok) awarded.push("PROFILE_EDITED");
  }

  return { ok: true, awarded };
}

/* -------- ONE-STOP RUNNER -------- */
export async function runAllAchievementChecks(userId, { includeLogin = false } = {}) {
  const results = [];
  results.push(await unlockAccountAge(userId));
  results.push(await unlockMoodEntries(userId));
  results.push(await unlockProfileMilestones(userId));
  if (includeLogin) results.push(await unlockLoginStreak(userId));
  return results;
}
