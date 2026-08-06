// services/email.service.js
import nodemailer from 'nodemailer';

const {
  SMTP_HOST,
  SMTP_PORT,
  SMTP_USER,
  SMTP_PASS,
  FROM_EMAIL,
} = process.env;

// Create a reusable transporter using SMTP.
// For port 587, keep secure:false (STARTTLS will be negotiated automatically).
const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port: Number(SMTP_PORT || 587),
  secure: false,
  auth: (SMTP_USER && SMTP_PASS) ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
});

/**
 * Low-level email sender.
 */
export async function sendEmail({ to, subject, text, html }) {
  if (!to) {
    console.warn('sendEmail: missing "to" address, skipping.');
    return;
  }
  try {
    return await transporter.sendMail({
      from: FROM_EMAIL || 'CampusWell <no-reply@campuswell.local>',
      to,
      subject,
      text,
      html,
    });
  } catch (err) {
    console.error('sendEmail error:', err);
    throw err;
  }
}
