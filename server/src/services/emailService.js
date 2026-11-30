const nodemailer = require('nodemailer');
const config = require('../config');

function isSmtpConfigured() {
  return Boolean(
    (config.GMAIL_USER && config.GMAIL_APP_PASSWORD) ||
      (config.SMTP_HOST && config.SMTP_USER && config.SMTP_PASS)
  );
}

function createTransporter() {
  if (config.GMAIL_USER && config.GMAIL_APP_PASSWORD) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: config.GMAIL_USER,
        pass: config.GMAIL_APP_PASSWORD,
      },
    });
  }
  if (config.SMTP_HOST && config.SMTP_USER && config.SMTP_PASS) {
    return nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_SECURE,
      auth: {
        user: config.SMTP_USER,
        pass: config.SMTP_PASS,
      },
    });
  }
  return null;
}

async function sendEmail({ db, to, subject, text, html }) {
  const toEmail = String(to || '').trim().toLowerCase();
  const nowIso = new Date().toISOString();
  if (!toEmail || !toEmail.includes('@')) {
    return { deliveryMode: 'skipped', status: 'invalid_email' };
  }

  const transporter = createTransporter();
  if (!transporter) {
    if (db) {
      db.prepare(
        'INSERT INTO email_logs (to_email, subject, body_text, delivery_mode, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(toEmail, subject, text, 'local_outbox', 'logged', nowIso);
    }
    return { deliveryMode: 'local_outbox', status: 'logged' };
  }

  try {
    await transporter.sendMail({
      from: config.EMAIL_FROM,
      to: toEmail,
      subject,
      text,
      html: html || `<div style="font-family:sans-serif;line-height:1.5">${text.replace(/\n/g, '<br/>')}</div>`,
    });
    if (db) {
      db.prepare(
        'INSERT INTO email_logs (to_email, subject, body_text, delivery_mode, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(toEmail, subject, text, 'smtp', 'sent', nowIso);
    }
    return { deliveryMode: 'smtp', status: 'sent' };
  } catch (err) {
    if (db) {
      db.prepare(
        'INSERT INTO email_logs (to_email, subject, body_text, delivery_mode, status, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(toEmail, subject, text, 'smtp', 'failed', err.message, nowIso);
    }
    return { deliveryMode: 'smtp', status: 'failed', error: err.message };
  }
}

async function sendVerificationCode({ db, email, code, portal = 'user' }) {
  const portalLabel = portal === 'admin' ? 'Government Admin Portal' : 'Citizen Portal';
  const subject = `JanAwaz Verification Code: ${code}`;
  const text = [
    `Hello,`,
    ``,
    `Your JanAwaz (${portalLabel}) Google email verification code is: ${code}`,
    `This code expires in 10 minutes.`,
    ``,
    `If you did not request this, you can safely ignore this email.`,
  ].join('\n');

  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
      <h2 style="margin:0 0 8px;color:#0f4c81;">JanAwaz Civic Issue Platform</h2>
      <p style="margin:0 0 16px;color:#334155;">Use this code to verify and attach your Google email to the <strong>${portalLabel}</strong>:</p>
      <div style="font-size:28px;font-weight:800;letter-spacing:6px;padding:14px 20px;background:#f1f5f9;border-radius:8px;text-align:center;color:#0f172a;">
        ${code}
      </div>
      <p style="margin:16px 0 0;font-size:12px;color:#64748b;">This code expires in 10 minutes.</p>
    </div>
  `;

  return sendEmail({ db, to: email, subject, text, html });
}

async function sendLoginConfirmation({ db, email, name, portal = 'user' }) {
  const portalLabel = portal === 'admin' ? 'Admin Portal' : 'Citizen Portal';
  const subject = `JanAwaz: Your Google email is connected (${portalLabel})`;
  const text = [
    `Hello ${name || 'Citizen'},`,
    ``,
    `Your Google email (${email}) is now connected to JanAwaz ${portalLabel}.`,
    `You will receive complaint confirmations and status updates directly at this email address.`,
  ].join('\n');

  return sendEmail({ db, to: email, subject, text });
}

async function sendComplaintNotificationEmail({ db, email, name, complaintId, subject, message }) {
  if (!email) return { deliveryMode: 'skipped', status: 'no_email' };
  const text = [
    `Hello ${name || 'Citizen'},`,
    ``,
    message,
    ``,
    `Complaint Reference: #${complaintId}`,
    `Track updates anytime inside JanAwaz -> My Reports.`,
  ].join('\n');

  return sendEmail({ db, to: email, subject, text });
}

module.exports = {
  isSmtpConfigured,
  sendEmail,
  sendVerificationCode,
  sendLoginConfirmation,
  sendComplaintNotificationEmail,
};
