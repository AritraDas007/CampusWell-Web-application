// services/streak.service.js
import pool from "../config/db.js";

/** Sydney-local -> Date string 'YYYY-MM-DD' */
function sydTodayYMD() {
  const nowSyd = new Date(new Date().toLocaleString('en-US', { timeZone: 'Australia/Sydney' }));
  return nowSyd.toISOString().slice(0, 10);
}

/** Internal: compute streak from DISTINCT Sydney-local days in a table with (user_id, created_at) */
async function computeStreakFromTable(userId, table, createdAtCol = "created_at") {
  if (!userId) return { current: 0, longest: 0 };

  const { rows } = await pool.query(
    `
    WITH days AS (
      SELECT DISTINCT (${createdAtCol} AT TIME ZONE 'Australia/Sydney')::date AS d
      FROM ${table}
      WHERE user_id = $1
    )
    SELECT d FROM days ORDER BY d DESC
    `,
    [userId]
  );

  if (rows.length === 0) return { current: 0, longest: 0 };

  // Set of 'YYYY-MM-DD'
  const set = new Set(rows.map(r => r.d.toISOString().slice(0,10)));
  const ymd = (d) => new Date(d).toISOString().slice(0,10);

  // current streak: walk back from Sydney "today"
  let current = 0;
  {
    let cursor = new Date(new Date().toLocaleString('en-US', { timeZone: 'Australia/Sydney' }));
    while (set.has(ymd(cursor))) {
      current += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  // longest streak: scan all recorded days
  const daysAsc = [...set].sort();
  let longest = 0, run = 0, prev = null;
  for (const key of daysAsc) {
    if (!prev) run = 1;
    else {
      const diff = Math.round((new Date(key) - new Date(prev)) / 86400000);
      run = (diff === 1) ? run + 1 : 1;
    }
    if (run > longest) longest = run;
    prev = key;
  }

  return { current, longest };
}

/* =========================
 * MOOD STREAKS (mood_entries)
 * ========================= */

export async function hasSubmittedMoodToday(userId) {
  if (!userId) return { ok: false, todaySubmitted: false };
  const { rows } = await pool.query(
    `
    SELECT 1
    FROM mood_entries
    WHERE user_id = $1
      AND (created_at AT TIME ZONE 'Australia/Sydney')::date =
          (now() AT TIME ZONE 'Australia/Sydney')::date
    LIMIT 1
    `,
    [userId]
  );
  return { ok: true, todaySubmitted: rows.length > 0 };
}

export async function computeMoodStreak(userId) {
  return computeStreakFromTable(userId, "mood_entries", "created_at");
}

/* =========================
 * LOGIN STREAKS (login_events)
 * ========================= */

async function ensureLoginEventsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS login_events (
      id         SERIAL PRIMARY KEY,
      user_id    INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

/** Record one login per Sydney day (idempotent per day). */
export async function recordLoginEvent(userId) {
  if (!userId) return { ok: false, createdToday: false };
  await ensureLoginEventsTable();

  const { rows } = await pool.query(
    `
    WITH already AS (
      SELECT 1 FROM login_events
      WHERE user_id = $1
        AND (created_at AT TIME ZONE 'Australia/Sydney')::date =
            (now() AT TIME ZONE 'Australia/Sydney')::date
      LIMIT 1
    )
    INSERT INTO login_events (user_id)
    SELECT $1
    WHERE NOT EXISTS (SELECT 1 FROM already)
    RETURNING id
    `,
    [userId]
  );
  return { ok: true, createdToday: rows.length > 0 };
}

export async function computeLoginStreak(userId) {
  await ensureLoginEventsTable();
  return computeStreakFromTable(userId, "login_events", "created_at");
}
