import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export function isEmailConfigured() {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass);
}

function createTransporter() {
  const isSecure = env.smtpSecure || env.smtpPort === 465;
  return nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: isSecure,
    requireTLS: !isSecure,
    auth: {
      user: env.smtpUser,
      pass: String(env.smtpPass || '').replace(/\s+/g, ''),
    },
  });
}

async function sendTransactionalEmail({ to, subject, heading, greetingName, lines, highlightValue, footerNote }) {
  if (!isEmailConfigured()) {
    const err = new Error(
      'Real email SMTP service is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS (Gmail App Password or Brevo/Resend SMTP) in backend/.env.'
    );
    err.status = 503;
    err.code = 'SMTP_NOT_CONFIGURED';
    throw err;
  }

  const recipientEmail = String(to || '').trim().toLowerCase();
  if (!recipientEmail || !recipientEmail.includes('@')) {
    const err = new Error('A valid recipient email address is required.');
    err.status = 400;
    throw err;
  }

  const brandName = env.emailFromName || 'Find Me';
  // SMTP_USER is strictly the sender (from); recipientEmail is strictly the dynamic receiver (to)
  const senderEmail = env.smtpUser;
  const replyToEmail = env.emailFrom || senderEmail;
  const safeName = String(greetingName || 'there')
    .replace(/[<>&"]/g, '')
    .trim();

  const bodyParagraphs = lines
    .map((line) => `<p style="margin:0 0 12px;">${String(line).replace(/[<>&"]/g, '')}</p>`)
    .join('\n    ');

  const highlightHtml = highlightValue
    ? `<p style="margin:0 0 14px;font-size:18px;font-weight:700;color:#111827;">Verification code: ${String(
        highlightValue
      ).replace(/[<>&"]/g, '')}</p>`
    : '';

  // Plain conversational transactional markup for strongest Gmail Primary Inbox delivery
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#111827;">
  <p style="margin:0 0 12px;">Hi ${safeName || 'there'},</p>
  ${bodyParagraphs}
  ${highlightHtml}
  <p style="margin:0;color:#4b5563;">${String(footerNote || '').replace(/[<>&"]/g, '')}</p>
  <p style="margin:14px 0 0;color:#6b7280;">— ${brandName} Team</p>
</body>
</html>`;

  const text = `Hi ${safeName || 'there'},\n\n${lines.join('\n')}${
    highlightValue ? `\n\nVerification code: ${highlightValue}` : ''
  }\n\n${footerNote || ''}\n\n— ${brandName} Team`;

  const transporter = createTransporter();
  const mailPayload = {
    from: `"${brandName}" <${senderEmail}>`,
    to: recipientEmail,
    subject,
    text,
    html,
  };
  if (replyToEmail && replyToEmail !== senderEmail) {
    mailPayload.replyTo = replyToEmail;
  }
  const info = await transporter.sendMail(mailPayload);

  console.log(
    `[Email] from=${senderEmail} to=${recipientEmail} subject="${subject}" accepted=${JSON.stringify(
      info.accepted
    )} rejected=${JSON.stringify(info.rejected)} msgId=${info.messageId} response="${info.response}"`
  );

  if (!info.accepted || !info.accepted.length) {
    const err = new Error(`Email provider rejected delivery to ${recipientEmail}`);
    err.status = 502;
    throw err;
  }

  return info;
}

export async function sendOtpEmail({ to, otp, purpose = 'verify', recipientName = 'there' }) {
  const isReset = purpose === 'password_reset';
  const brandName = env.emailFromName || 'Find Me';
  return sendTransactionalEmail({
    to,
    subject: isReset ? `Reset your ${brandName} password` : `Confirm your ${brandName} email address`,
    heading: isReset ? 'Password Reset Code' : 'Email Verification Code',
    greetingName: recipientName,
    lines: [
      isReset
        ? 'Use the verification code below to reset your Find Me password:'
        : 'Enter the verification code below to confirm your email address on Find Me:',
    ],
    highlightValue: otp,
    footerNote: "This code is valid for 5 minutes and can only be used once. If you didn't request this, you can ignore this message.",
  });
}

export async function sendMeetupPinEmail({
  to,
  recipientName = 'there',
  counterpartyName,
  bookingCode,
  activityName,
  publicVenue,
  bookingDate,
  startTime,
  pin,
}) {
  const brandName = env.emailFromName || 'Find Me';
  return sendTransactionalEmail({
    to,
    subject: `${brandName} — Safety Meetup PIN for booking ${bookingCode}`,
    heading: `In-Person Safety PIN (${bookingCode})`,
    greetingName: recipientName,
    lines: [
      `Your booking (${activityName}) with ${counterpartyName} on ${String(bookingDate).slice(
        0,
        10
      )} at ${startTime} (${publicVenue}) is confirmed and paid.`,
      `Your personal 4-digit Meetup Safety PIN to share when you meet ${counterpartyName} in person:`,
    ],
    highlightValue: pin,
    footerNote: `Ask ${counterpartyName} for their PIN as well and enter it in your Find Me dashboard so both sides verify safely in person.`,
  });
}
