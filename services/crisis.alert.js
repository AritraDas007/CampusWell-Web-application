// services/crisis.service.js
import pool from '../config/db.js';
import { sendConsultantEscalationEmail } from './notification.service.js';
/**
 * Checks if the given mood score is below the crisis threshold.
 * Returns true if the score is considered "low mood".
 */
export function isLowMood(score, threshold = Number(process.env.CRISIS_THRESHOLD || 6)) {
  if (typeof score !== 'number' || isNaN(score)) {
    throw new Error('isLowMood: score must be a valid number');
  }
  return score < threshold;
}

/**
 * Insert a "LOW_MOOD_TODAY" alert row for the given mood entry.
 * - Derives alert_date from createdAt in Australia/Sydney.
 * - Dedupes via ON CONFLICT (user_id, alert_type, alert_date) DO NOTHING.
 */
export async function addLowMoodAlert({ userId, moodEntryId, score, createdAt }) {
  const client = await pool.connect();
  try {
    const { rows: [d] } = await client.query(
      `SELECT (timezone('Australia/Sydney', $1::timestamptz))::date AS day`,
      [createdAt]
    );
    const alertDate = d.day;

    const { rowCount } = await client.query(
      `INSERT INTO crisis_alerts (user_id, alert_type, alert_date, details, mood_entry_id)
       VALUES ($1, 'LOW_MOOD_TODAY', $2, $3::jsonb, $4)
       ON CONFLICT (user_id, alert_type, alert_date) DO NOTHING`,
      [userId, alertDate, JSON.stringify({ score }), moodEntryId]
    );

    return { inserted: rowCount > 0, alertDate: String(alertDate) };
  } finally {
    client.release();
  }
}


const CRISIS_THRESHOLD = Number(process.env.CRISIS_THRESHOLD || 6);
const CONSULTANT_EMAIL_FALLBACK = process.env.CONSULTANT_EMAIL_FALLBACK || '';

/**
 * Returns true if the user has low mood for each of the last 3 calendar days (AUS/Sydney),
 * considering at least one entry per day and all below threshold.
 */
export async function hasThreeConsecutiveLowDays(userId, threshold = CRISIS_THRESHOLD) {
  const client = await pool.connect();
  try {
    const { rows } = await client.query(
      `WITH days AS (
         SELECT generate_series(
           (NOW() AT TIME ZONE 'Australia/Sydney')::date - INTERVAL '2 day',
           (NOW() AT TIME ZONE 'Australia/Sydney')::date,
           INTERVAL '1 day'
         )::date AS day
       ),
       daily AS (
         SELECT d.day,
                MIN(me.score) FILTER (
                  WHERE me.user_id = $1 AND me.created_at::date = d.day
                ) AS score
         FROM days d
         LEFT JOIN mood_entries me
           ON me.user_id = $1 AND me.created_at::date = d.day
         GROUP BY d.day
       )
       SELECT day, score
       FROM daily
       ORDER BY day ASC`,
      [userId]
    );
    return rows.length === 3 && rows.every(r => r.score !== null && Number(r.score) < threshold);
  } finally {
    client.release();
  }
}

/**
 * If the user meets the 3-day rule, try to open a consultant case (one active per consultant).
 * - Looks up the consultant email (user.consultant_email or fallback).
 * - If the consultant is free (no open case), opens a case, logs crisis_alert, and emails the consultant.
 * - If busy, does nothing (returns {status:'BUSY'}).
 */
export async function escalateToConsultantIfEligible({ userId, moodEntryId, createdAt }) {
  const client = await pool.connect();
  try {
    // Normalize createdAt -> alertDate (AUS/Sydney)
    const { rows: [d] } = await client.query(
      `SELECT (timezone('Australia/Sydney', $1::timestamptz))::date AS day`,
      [createdAt]
    );
    const alertDate = d.day;

    // Check the condition first
    const eligible = await hasThreeConsecutiveLowDays(userId);
    if (!eligible) return { status: 'NOT_ELIGIBLE' };

    // Who is the consultant?
    const { rows: [u] } = await client.query(
      `SELECT u.email,
              COALESCE(u.consultant_email, $2) AS consultant_email
       FROM users u
       WHERE u.user_id = $1`,
      [userId, CONSULTANT_EMAIL_FALLBACK]
    );
    const consultantEmail = u?.consultant_email || '';
    if (!consultantEmail) return { status: 'NO_CONSULTANT' };

    // Avoid duplicate escalation logs for the same day
    const { rows: [already] } = await client.query(
      `SELECT 1 FROM crisis_alerts
       WHERE user_id = $1 AND alert_type = 'CONSECUTIVE_3_DAYS' AND alert_date = $2`,
      [userId, alertDate]
    );
    if (already) return { status: 'ALREADY_LOGGED' };

    // Try to open a case (one active per consultant enforced by unique partial index)
    await client.query('BEGIN');

    let caseId = null;
    try {
      const { rows: [c] } = await client.query(
        `INSERT INTO consultant_cases (consultant_email, user_id, mood_entry_id)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [consultantEmail, userId, moodEntryId || null]
      );
      caseId = c.id;
    } catch (e) {
      // Most likely: consultant already has an active case (unique index violation)
      await client.query('ROLLBACK');
      return { status: 'BUSY' };
    }

    // Log the escalation alert
    await client.query(
      `INSERT INTO crisis_alerts (user_id, alert_type, alert_date, details, mood_entry_id)
       VALUES ($1, 'CONSECUTIVE_3_DAYS', $2, '{}'::jsonb, $3)
       ON CONFLICT (user_id, alert_type, alert_date) DO NOTHING`,
      [userId, alertDate, moodEntryId || null]
    );

    await client.query('COMMIT');

    // Send the email (outside the transaction)
    await sendConsultantEscalationEmail({ to: consultantEmail, userId });

    return { status: 'OPENED', caseId };
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { }
    throw err;
  } finally {
    client.release();
  }
}
