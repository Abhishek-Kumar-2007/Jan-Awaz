const express = require('express');
const crypto = require('crypto');
const { hashPassword, verifyPassword, signToken, requireAuth } = require('../utils/security');
const config = require('../config');
const emailService = require('../services/emailService');

function hashOtpCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

function defaultNameFromEmail(email) {
  const local = String(email || '').split('@')[0] || 'Citizen';
  return local
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function issueSessionForGoogleEmail({ db, email, name, portal = 'user', language = 'en', departmentId = 1 }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const displayName = String(name || '').trim() || defaultNameFromEmail(normalizedEmail);
  const nowIso = new Date().toISOString();

  if (portal === 'admin') {
    let admin = db
      .prepare(
        `SELECT a.*, d.name AS department_name
         FROM admins a LEFT JOIN departments d ON d.id = a.department_id
         WHERE lower(a.unique_email) = ?`
      )
      .get(normalizedEmail);

    if (!admin) {
      const dept = db.prepare('SELECT id, name FROM departments WHERE id = ?').get(Number(departmentId) || 1);
      const randomPass = hashPassword(crypto.randomBytes(18).toString('hex'));
      const res = db
        .prepare(
          `INSERT INTO admins (unique_email, name, password_hash, department_id, auth_provider, google_email_verified, created_at)
           VALUES (?, ?, ?, ?, 'google', 1, ?)`
        )
        .run(normalizedEmail, displayName, randomPass, dept ? dept.id : 1, nowIso);

      const newId = Number(res.lastInsertRowid);
      db.prepare(
        'INSERT INTO admin_logs (admin_id, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        newId,
        'ADMIN_GOOGLE_LINKED',
        'admin',
        newId,
        JSON.stringify({ unique_email: normalizedEmail }),
        nowIso
      );

      admin = db
        .prepare(
          `SELECT a.*, d.name AS department_name
           FROM admins a LEFT JOIN departments d ON d.id = a.department_id
           WHERE a.id = ?`
        )
        .get(newId);
    } else {
      db.prepare("UPDATE admins SET auth_provider = 'google', google_email_verified = 1 WHERE id = ?").run(admin.id);
    }

    const token = signToken({
      id: admin.id,
      email: admin.unique_email,
      name: admin.name,
      department_id: admin.department_id,
      role: 'admin',
    });

    return {
      token,
      user: {
        id: admin.id,
        name: admin.name,
        email: admin.unique_email,
        department_id: admin.department_id,
        department_name: admin.department_name,
        auth_provider: 'google',
        google_email_verified: true,
        role: 'admin',
      },
    };
  }

  // Citizen portal
  let user = db
    .prepare('SELECT id, name, email, phone, language, auth_provider, google_email_verified, created_at FROM users WHERE lower(email) = ?')
    .get(normalizedEmail);

  if (!user) {
    const lang = config.SUPPORTED_LANGUAGES.includes(language) ? language : 'en';
    const randomPass = hashPassword(crypto.randomBytes(18).toString('hex'));
    const res = db
      .prepare(
        `INSERT INTO users (name, email, phone, password_hash, language, auth_provider, google_email_verified, created_at)
         VALUES (?, ?, NULL, ?, ?, 'google', 1, ?)`
      )
      .run(displayName, normalizedEmail, randomPass, lang, nowIso);
    user = db
      .prepare('SELECT id, name, email, phone, language, auth_provider, google_email_verified, created_at FROM users WHERE id = ?')
      .get(Number(res.lastInsertRowid));
  } else {
    db.prepare("UPDATE users SET auth_provider = 'google', google_email_verified = 1 WHERE id = ?").run(user.id);
    user = db
      .prepare('SELECT id, name, email, phone, language, auth_provider, google_email_verified, created_at FROM users WHERE id = ?')
      .get(user.id);
  }

  const token = signToken({ id: user.id, email: user.email, name: user.name, role: 'user' });
  return {
    token,
    user: {
      ...user,
      google_email_verified: Boolean(user.google_email_verified),
      role: 'user',
    },
  };
}

function createAuthRouter(db) {
  const router = express.Router();

  router.post('/register', async (req, res) => {
    try {
      const name = String(req.body.name || '').trim();
      const email = String(req.body.email || '').trim().toLowerCase();
      const phone = String(req.body.phone || '').trim();
      const password = String(req.body.password || '');
      const language = config.SUPPORTED_LANGUAGES.includes(req.body.language) ? req.body.language : 'en';

      if (!name || !email || !email.includes('@')) {
        return res.status(400).json({ error: 'Valid name and email are required' });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters' });
      }

      const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
      if (existing) {
        return res.status(409).json({ error: 'A citizen account with this email already exists' });
      }

      const passwordHash = hashPassword(password);
      const nowIso = new Date().toISOString();
      const result = db
        .prepare(
          'INSERT INTO users (name, email, phone, password_hash, language, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(name, email, phone || null, passwordHash, language, nowIso);

      const user = db
        .prepare('SELECT id, name, email, phone, language, auth_provider, google_email_verified, created_at FROM users WHERE id = ?')
        .get(Number(result.lastInsertRowid));

      await emailService.sendLoginConfirmation({ db, email: user.email, name: user.name, portal: 'user' }).catch(() => {});

      const token = signToken({ id: user.id, email: user.email, name: user.name, role: 'user' });
      return res.status(201).json({
        token,
        user: { ...user, google_email_verified: Boolean(user.google_email_verified), role: 'user' },
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/login', (req, res) => {
    try {
      const email = String(req.body.email || '').trim().toLowerCase();
      const password = String(req.body.password || '');
      const user = db.prepare('SELECT * FROM users WHERE lower(email) = ?').get(email);
      if (!user || !verifyPassword(password, user.password_hash)) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      const token = signToken({ id: user.id, email: user.email, name: user.name, role: 'user' });
      return res.json({
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          language: user.language,
          auth_provider: user.auth_provider || 'local',
          google_email_verified: Boolean(user.google_email_verified),
          role: 'user',
        },
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/admin/register', async (req, res) => {
    try {
      const name = String(req.body.name || '').trim();
      const uniqueEmail = String(req.body.email || req.body.unique_email || '').trim().toLowerCase();
      const password = String(req.body.password || '');
      const departmentId = req.body.department_id ? Number(req.body.department_id) : 1;

      if (!name || !uniqueEmail || !uniqueEmail.includes('@')) {
        return res.status(400).json({ error: 'Valid admin name and unique email address are required' });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters' });
      }

      // Enforce strictly unique admin email: one email can belong to only one admin
      const existingAdmin = db
        .prepare('SELECT id FROM admins WHERE lower(unique_email) = ?')
        .get(uniqueEmail);
      if (existingAdmin) {
        return res.status(409).json({
          error: 'An admin account with this unique email already exists. One email can belong to only one admin.',
        });
      }

      const dept = db.prepare('SELECT id, name FROM departments WHERE id = ?').get(departmentId);
      if (!dept) {
        return res.status(400).json({ error: 'Invalid department selected' });
      }

      const passwordHash = hashPassword(password);
      const nowIso = new Date().toISOString();
      const result = db
        .prepare(
          'INSERT INTO admins (unique_email, name, password_hash, department_id, created_at) VALUES (?, ?, ?, ?, ?)'
        )
        .run(uniqueEmail, name, passwordHash, dept.id, nowIso);

      const adminId = Number(result.lastInsertRowid);
      db.prepare(
        'INSERT INTO admin_logs (admin_id, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(adminId, 'ADMIN_CREATED', 'admin', adminId, JSON.stringify({ unique_email: uniqueEmail }), nowIso);

      const admin = db
        .prepare(
          `SELECT a.id, a.unique_email AS email, a.name, a.department_id, d.name AS department_name,
                  a.auth_provider, a.google_email_verified, a.created_at
           FROM admins a LEFT JOIN departments d ON d.id = a.department_id WHERE a.id = ?`
        )
        .get(adminId);

      await emailService.sendLoginConfirmation({ db, email: admin.email, name: admin.name, portal: 'admin' }).catch(() => {});

      const token = signToken({
        id: admin.id,
        email: admin.email,
        name: admin.name,
        department_id: admin.department_id,
        role: 'admin',
      });

      return res.status(201).json({
        token,
        user: { ...admin, google_email_verified: Boolean(admin.google_email_verified), role: 'admin' },
      });
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) {
        return res.status(409).json({
          error: 'An admin account with this unique email already exists.',
        });
      }
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/admin/login', (req, res) => {
    try {
      const email = String(req.body.email || req.body.unique_email || '').trim().toLowerCase();
      const password = String(req.body.password || '');
      const admin = db
        .prepare(
          `SELECT a.*, d.name AS department_name
           FROM admins a LEFT JOIN departments d ON d.id = a.department_id
           WHERE lower(a.unique_email) = ?`
        )
        .get(email);

      if (!admin || !verifyPassword(password, admin.password_hash)) {
        return res.status(401).json({ error: 'Invalid admin email or password' });
      }

      const token = signToken({
        id: admin.id,
        email: admin.unique_email,
        name: admin.name,
        department_id: admin.department_id,
        role: 'admin',
      });

      return res.json({
        token,
        user: {
          id: admin.id,
          name: admin.name,
          email: admin.unique_email,
          department_id: admin.department_id,
          department_name: admin.department_name,
          auth_provider: admin.auth_provider || 'local',
          google_email_verified: Boolean(admin.google_email_verified),
          role: 'admin',
        },
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  });

  // Google Email & OAuth integration
  router.get('/google/config', (_req, res) => {
    res.json({
      oauthEnabled: Boolean(config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET),
      smtpConfigured: emailService.isSmtpConfigured(),
    });
  });

  router.get('/google', (req, res) => {
    if (!config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET) {
      return res.status(400).json({
        error: 'Google OAuth Client ID/Secret not configured on server. Use Google Email Verification Code below.',
      });
    }
    const portal = req.query.portal === 'admin' ? 'admin' : 'user';
    const redirectUri = `${config.APP_BASE_URL}/api/auth/google/callback`;
    const params = new URLSearchParams({
      client_id: config.GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'offline',
      prompt: 'select_account',
      state: portal,
    });
    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  router.get('/google/callback', async (req, res) => {
    try {
      const code = String(req.query.code || '');
      const portal = req.query.state === 'admin' ? 'admin' : 'user';
      if (!code || !config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET) {
        return res.redirect('/auth?error=google_oauth_failed');
      }

      const redirectUri = `${config.APP_BASE_URL}/api/auth/google/callback`;
      const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: config.GOOGLE_CLIENT_ID,
          client_secret: config.GOOGLE_CLIENT_SECRET,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      const tokenData = await tokenResp.json();
      if (!tokenResp.ok || !tokenData.access_token) {
        return res.redirect('/auth?error=google_token_error');
      }

      const profileResp = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const profile = await profileResp.json();
      if (!profileResp.ok || !profile.email) {
        return res.redirect('/auth?error=google_profile_error');
      }

      const session = issueSessionForGoogleEmail({
        db,
        email: profile.email,
        name: profile.name,
        portal,
      });

      await emailService
        .sendLoginConfirmation({ db, email: session.user.email, name: session.user.name, portal })
        .catch(() => {});

      return res.redirect(`/auth?google_token=${encodeURIComponent(session.token)}`);
    } catch {
      return res.redirect('/auth?error=google_oauth_failed');
    }
  });

  router.post('/google/send-code', async (req, res) => {
    try {
      const email = String(req.body.email || '').trim().toLowerCase();
      const portal = req.body.portal === 'admin' ? 'admin' : 'user';
      if (!email || !email.includes('@')) {
        return res.status(400).json({ error: 'Please enter a valid Google email address' });
      }
      if (portal === 'admin') {
        const existingAdmin = db.prepare('SELECT id FROM admins WHERE lower(unique_email) = ?').get(email);
        if (!existingAdmin) {
          return res.status(403).json({
            error: 'Access denied: only authorized Admin email addresses can sign in to the Admin Portal.',
          });
        }
      }

      const code = String(crypto.randomInt(100000, 999999));
      const expiresAt = new Date(Date.now() + 10 * 60000).toISOString();
      const nowIso = new Date().toISOString();

      db.prepare('UPDATE email_verifications SET used = 1 WHERE lower(email) = ? AND portal = ? AND used = 0').run(
        email,
        portal
      );
      db.prepare(
        'INSERT INTO email_verifications (email, portal, code_hash, expires_at, used, created_at) VALUES (?, ?, ?, ?, 0, ?)'
      ).run(email, portal, hashOtpCode(code), expiresAt, nowIso);

      const delivery = await emailService.sendVerificationCode({ db, email, code, portal });
      if (delivery.status === 'failed') {
        return res.status(502).json({
          error: `Could not send verification email via SMTP: ${delivery.error}`,
        });
      }

      return res.json({
        ok: true,
        email,
        deliveryMode: delivery.deliveryMode,
        message:
          delivery.deliveryMode === 'smtp'
            ? `Verification code sent to ${email}. Check your Gmail inbox.`
            : `Email logged in local outbox for ${email} (configure GMAIL_USER & GMAIL_APP_PASSWORD in .env for live Gmail delivery).`,
        ...(delivery.deliveryMode === 'local_outbox' ? { previewCode: code } : {}),
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/google/verify-code', async (req, res) => {
    try {
      const email = String(req.body.email || '').trim().toLowerCase();
      const code = String(req.body.code || '').trim();
      const name = String(req.body.name || '').trim();
      const portal = req.body.portal === 'admin' ? 'admin' : 'user';
      const language = config.SUPPORTED_LANGUAGES.includes(req.body.language) ? req.body.language : 'en';
      const departmentId = req.body.department_id ? Number(req.body.department_id) : 1;

      if (!email || !code) {
        return res.status(400).json({ error: 'Google email and 6-digit verification code are required' });
      }
      if (portal === 'admin') {
        const existingAdmin = db.prepare('SELECT id FROM admins WHERE lower(unique_email) = ?').get(email);
        if (!existingAdmin) {
          return res.status(403).json({
            error: 'Access denied: only authorized Admin email addresses can sign in to the Admin Portal.',
          });
        }
      }

      const record = db
        .prepare(
          `SELECT * FROM email_verifications
           WHERE lower(email) = ? AND portal = ? AND used = 0
           ORDER BY id DESC LIMIT 1`
        )
        .get(email, portal);

      if (!record || record.code_hash !== hashOtpCode(code)) {
        return res.status(401).json({ error: 'Invalid verification code' });
      }
      if (Date.parse(record.expires_at) < Date.now()) {
        return res.status(401).json({ error: 'Verification code expired. Please request a new code.' });
      }

      db.prepare('UPDATE email_verifications SET used = 1 WHERE id = ?').run(record.id);

      const session = issueSessionForGoogleEmail({
        db,
        email,
        name,
        portal,
        language,
        departmentId,
      });

      const emailDelivery = await emailService
        .sendLoginConfirmation({ db, email: session.user.email, name: session.user.name, portal })
        .catch(() => ({ deliveryMode: 'local_outbox', status: 'logged' }));

      return res.json({ ...session, emailDelivery });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.get('/emails', requireAuth, (req, res) => {
    const email = String(req.auth.email || '').toLowerCase();
    const emails = db
      .prepare('SELECT id, to_email, subject, body_text, delivery_mode, status, created_at FROM email_logs WHERE lower(to_email) = ? ORDER BY id DESC LIMIT 25')
      .all(email);
    res.json({ emails });
  });

  router.get('/me', requireAuth, (req, res) => {
    if (req.auth.role === 'admin') {
      const admin = db
        .prepare(
          `SELECT a.id, a.unique_email AS email, a.name, a.department_id, d.name AS department_name,
                  a.auth_provider, a.google_email_verified, a.created_at
           FROM admins a LEFT JOIN departments d ON d.id = a.department_id WHERE a.id = ?`
        )
        .get(req.auth.id);
      if (!admin) return res.status(404).json({ error: 'Admin not found' });
      return res.json({
        user: { ...admin, google_email_verified: Boolean(admin.google_email_verified), role: 'admin' },
      });
    }

    const user = db
      .prepare('SELECT id, name, email, phone, language, auth_provider, google_email_verified, created_at FROM users WHERE id = ?')
      .get(req.auth.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({
      user: { ...user, google_email_verified: Boolean(user.google_email_verified), role: 'user' },
    });
  });

  router.patch('/language', requireAuth, (req, res) => {
    const language = String(req.body.language || 'en');
    if (!config.SUPPORTED_LANGUAGES.includes(language)) {
      return res.status(400).json({ error: 'Unsupported language' });
    }
    if (req.auth.role === 'user') {
      db.prepare('UPDATE users SET language = ? WHERE id = ?').run(language, req.auth.id);
    }
    return res.json({ language });
  });

  return router;
}

module.exports = createAuthRouter;
