// services/notification.service.js
import { sendEmail } from './email.service.js';
import pool from '../config/db.js';

/**
 * Send the "low mood" check-in email to a known email address.
 */
export async function sendLowMoodEmail({ to, score }) {
  if (!to) return;

  const subject = `Checking in: We're here for you`;

  const text = [
    `We noticed your mood score today was ${score}. Bad days happen—you're not alone.`,
    `A few quick ideas that might help:`,
    `• Take a short walk or try 5 minutes of breathing`,
    `• Write down one thing you're grateful for`,
    `• Reach out to a friend or classmate`,
    ``,
    `If you'd like to talk, support is available.`,
    `— CampusWell`,
  ].join('\n');

  const html = `
    <p>Hi there,</p>
    <p>We noticed your mood score today was on the low side (<strong>${score}</strong>). Bad days happen — you're not alone.</p>
    <p>Here are a few small ideas that might help:</p>
    <ul>
      <li>Take a short walk or try 5 minutes of deep breathing</li>
      <li>Write down one thing you're grateful for</li>
      <li>Reach out to a friend or classmate</li>
    </ul>
    <p>If you'd like to talk, support is available.</p>
    <p>— CampusWell</p>
  `;

  await sendEmail({ to, subject, text, html });
}

/**
 * Convenience: look up the user's email by userId and send the low-mood email.
 */
export async function sendLowMoodEmailForUserId({ userId, score }) {
  const client = await pool.connect();
  try {
    const { rows: [u] } = await client.query(
      'SELECT email FROM users WHERE user_id = $1',
      [userId]
    );
    if (!u?.email) {
      console.warn(`sendLowMoodEmailForUserId: no email for user_id=${userId}`);
      return;
    }
    await sendLowMoodEmail({ to: u.email, score });
  } finally {
    client.release();
  }
}


/**
 * Notify the consultant that a student has had 3 consecutive low-mood days.
 */
export async function sendConsultantEscalationEmail({ to, userId }) {
  if (!to) return;

  const subject = `Crisis Alert: Student needs a check-in`;
  const text = `Student user_id ${userId} has reported low mood scores for three consecutive days. Please reach out for a check-in. — CampusWell`;
  const html = `
    <p>Hello,</p>
    <p>The student with user_id <strong>${userId}</strong> has reported low mood for three consecutive days.</p>
    <p>Please reach out to schedule a check-in.</p>
    <p>— CampusWell</p>
  `;

  await sendEmail({ to, subject, text, html });
}


