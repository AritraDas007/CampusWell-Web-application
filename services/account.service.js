// services/account.service.js
import pool from "../config/db.js";

/**
 * Compute account age using users.created_at with Australia/Sydney day boundaries.
 * Returns: { days, years, createdAt }  (days and years are integers)
 */
export async function computeAccountAge(userId) {
  const { rows } = await pool.query(
    `
    SELECT
      created_at,
      ((now() AT TIME ZONE 'Australia/Sydney')::date
        - (created_at AT TIME ZONE 'Australia/Sydney')::date) AS days
    FROM users
    WHERE user_id = $1
    `,
    [userId]
  );
  if (rows.length === 0) return { days: 0, years: 0, createdAt: null };

  const createdAt = rows[0].created_at; // JS Date via pg
  const days = Number(rows[0].days) || 0;
  const years = Math.floor(days / 365);
  return { days, years, createdAt };
}

/**
 * OPTIONAL: “Engagement age” = earliest of account creation, first mood entry, first login.
 * If login_events isn’t created yet, it’s ignored safely.
 * Returns: { days, firstActivityAt }
 */
export async function computeEngagementAge(userId) {
  // Check if login_events exists; if not, skip it.
  const { rows: loginTbl } = await pool.query(
    `SELECT to_regclass('public.login_events') IS NOT NULL AS exists`
  );
  const hasLoginEvents = loginTbl[0]?.exists;

  const { rows } = await pool.query(
    `
    WITH u AS (
      SELECT (created_at AT TIME ZONE 'Australia/Sydney') AS ts
      FROM users WHERE user_id = $1
    ),
    me AS (
      SELECT MIN(created_at AT TIME ZONE 'Australia/Sydney') AS ts
      FROM mood_entries WHERE user_id = $1
    )
    ${hasLoginEvents ? `, le AS (
      SELECT MIN(created_at AT TIME ZONE 'Australia/Sydney') AS ts
      FROM login_events WHERE user_id = $1
    )` : ``}
    SELECT
      ${hasLoginEvents
        ? `LEAST((SELECT ts FROM u),
                 COALESCE((SELECT ts FROM me), 'infinity'),
                 COALESCE((SELECT ts FROM le), 'infinity'))`
        : `LEAST((SELECT ts FROM u),
                 COALESCE((SELECT ts FROM me), 'infinity'))`
      } AS first_ts,
      (now() AT TIME ZONE 'Australia/Sydney')::date
        - (
          ${
            hasLoginEvents
              ? `LEAST((SELECT ts FROM u),
                       COALESCE((SELECT ts FROM me), 'infinity'),
                       COALESCE((SELECT ts FROM le), 'infinity'))`
              : `LEAST((SELECT ts FROM u),
                       COALESCE((SELECT ts FROM me), 'infinity'))`
          }
        )::date AS days
    `,
    [userId]
  );

  const firstActivityAt = rows[0]?.first_ts || null;
  const days = rows[0]?.days != null ? Number(rows[0].days) : 0;
  return { days, firstActivityAt };
}

/** Optional helper: bucket the age into a simple tier for UI badges. */
export function tenureTier(days) {
  if (days < 7) return "New";
  if (days < 30) return "First Month";
  if (days < 90) return "Quarter 1";
  if (days < 180) return "Half Year";
  if (days < 365) return "Year 1";
  const years = Math.floor(days / 365);
  return `${years}+ Years`;
}
