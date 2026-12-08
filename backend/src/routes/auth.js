import express from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { query } from '../config/db.js';
import {
  authenticate,
  getActiveMembership,
  optionalAuth,
  signOtpProofToken,
  signToken,
  verifyOtpProofToken,
} from '../middleware/auth.js';
import { uploadMiddleware, resolveStoredFileUrl } from '../middleware/upload.js';
import { generateSecureOtp, hashOtp, timingSafeEqualHex } from '../utils/crypto.js';
import { isEmailConfigured, sendOtpEmail } from '../services/emailService.js';
import { isSmsConfigured, sendOtpSms, verifyExternalSmsOtp } from '../services/smsService.js';
import { env } from '../config/env.js';

const router = express.Router();

const otpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many OTP requests. Please wait 15 minutes before trying again.' },
});

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many OTP verification attempts. Please wait and try again.' },
});

function sanitizeUser(u) {
  if (!u) return null;
  const { password_hash, verification_code, reset_token, reset_token_expires, ...safe } = u;
  return safe;
}

function computeAge(dobStr) {
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return null;
  const diff = Date.now() - dob.getTime();
  return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function normalizePhone(phone) {
  const raw = String(phone || '').trim().replace(/\s+/g, '');
  if (!raw) return '';
  if (/^\d{10}$/.test(raw)) return `+91${raw}`;
  return raw;
}

function isValidPhone(phone) {
  return /^\+?[1-9]\d{7,14}$/.test(normalizePhone(phone));
}

router.get('/providers', (_req, res) => {
  res.json({
    emailConfigured: isEmailConfigured(),
    smsConfigured: isSmsConfigured(),
    razorpayConfigured: Boolean(env.razorpayKeyId && env.razorpayKeySecret),
    kycProviderConfigured: Boolean(env.kycProvider && env.kycApiKey),
  });
});

// Send Real Email or Mobile OTP (60s cooldown, 5-min expiry, hashed storage)
router.post('/otp/send', otpSendLimiter, optionalAuth, async (req, res) => {
  try {
    const { target, channel, purpose = 'verify', name } = req.body;
    if (!['email', 'phone'].includes(channel)) {
      return res.status(400).json({ error: 'Channel must be email or phone' });
    }
    if (!['register', 'verify', 'password_reset'].includes(purpose)) {
      return res.status(400).json({ error: 'Invalid OTP purpose' });
    }

    const cleanTarget =
      channel === 'email' ? String(target || '').trim().toLowerCase() : normalizePhone(target);

    if (channel === 'email' && !isValidEmail(cleanTarget)) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }
    if (channel === 'phone' && !isValidPhone(cleanTarget)) {
      return res.status(400).json({ error: 'Please enter a valid mobile number (e.g. +919876543210)' });
    }

    // Duplicate registration guard before sending OTP
    if (purpose === 'register') {
      const col = channel === 'email' ? 'LOWER(email) = LOWER($1)' : 'phone = $1';
      const dup = await query(`SELECT id FROM users WHERE ${col}`, [cleanTarget]);
      if (dup.rows.length) {
        return res.status(409).json({
          error: `An account with this ${channel === 'email' ? 'email' : 'mobile number'} is already registered.`,
        });
      }
    }

    let targetUser = req.user || null;
    if (purpose === 'password_reset' || (purpose === 'verify' && !targetUser && channel === 'email')) {
      if (channel !== 'email') {
        return res.status(400).json({ error: 'Password reset uses verified email OTP' });
      }
      const uRes = await query('SELECT id, name, email, is_suspended FROM users WHERE LOWER(email) = LOWER($1)', [
        cleanTarget,
      ]);
      if (!uRes.rows.length) {
        return res.status(404).json({ error: 'No account found with that email address' });
      }
      if (uRes.rows[0].is_suspended) {
        return res.status(403).json({ error: 'Account suspended. Contact Find Me support.' });
      }
      targetUser = uRes.rows[0];
    }

    // 60-second resend cooldown check
    const recent = await query(
      `SELECT id, EXTRACT(EPOCH FROM (NOW() - last_sent_at))::int AS elapsed_sec
       FROM otp_verifications
       WHERE target = $1 AND channel = $2 AND purpose = $3
       ORDER BY created_at DESC LIMIT 1`,
      [cleanTarget, channel, purpose]
    );
    if (recent.rows.length && recent.rows[0].elapsed_sec < 60) {
      const wait = 60 - recent.rows[0].elapsed_sec;
      return res.status(429).json({
        error: `Please wait ${wait} seconds before requesting another OTP.`,
        retryAfterSeconds: wait,
      });
    }

    // Invalidate previous unconsumed OTPs for this target/channel/purpose
    await query(
      `UPDATE otp_verifications
       SET consumed_at = NOW()
       WHERE target = $1 AND channel = $2 AND purpose = $3 AND consumed_at IS NULL`,
      [cleanTarget, channel, purpose]
    );

    const otp = generateSecureOtp();
    const otpHash = hashOtp(cleanTarget, channel, purpose, otp);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    const { rows: inserted } = await query(
      `INSERT INTO otp_verifications (user_id, target, channel, purpose, otp_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [targetUser?.id || null, cleanTarget, channel, purpose, otpHash, expiresAt]
    );

    try {
      if (channel === 'email') {
        await sendOtpEmail({
          to: cleanTarget,
          otp,
          purpose,
          recipientName: name || targetUser?.name || 'there',
        });
      } else {
        await sendOtpSms({ toPhone: cleanTarget, otp });
      }
    } catch (deliveryErr) {
      await query('DELETE FROM otp_verifications WHERE id = $1', [inserted[0].id]);
      return res.status(deliveryErr.status || 502).json({
        error: deliveryErr.message || 'Failed to deliver OTP. Please check provider settings.',
        code: deliveryErr.code,
      });
    }

    res.json({
      sent: true,
      channel,
      expiresInSeconds: 300,
      resendCooldownSeconds: 60,
      message:
        channel === 'email'
          ? `A 6-digit verification OTP has been sent to ${cleanTarget}. It expires in 5 minutes.`
          : `A 6-digit verification OTP has been sent via SMS to ${cleanTarget}. It expires in 5 minutes.`,
    });
  } catch (err) {
    console.error('Send OTP error:', err);
    res.status(500).json({ error: 'Failed to process OTP request' });
  }
});

// Verify OTP (checks 5-min expiry, max 5 attempts, HMAC hash, single-use invalidation)
router.post('/otp/verify', otpVerifyLimiter, optionalAuth, async (req, res) => {
  try {
    const { target, channel, purpose = 'verify', otp } = req.body;
    if (!['email', 'phone'].includes(channel) || !otp) {
      return res.status(400).json({ error: 'Channel and 6-digit OTP are required' });
    }

    const cleanTarget =
      channel === 'email' ? String(target || '').trim().toLowerCase() : normalizePhone(target);
    const cleanOtp = String(otp).trim();

    const { rows } = await query(
      `SELECT * FROM otp_verifications
       WHERE target = $1 AND channel = $2 AND purpose = $3 AND consumed_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [cleanTarget, channel, purpose]
    );

    if (!rows.length) {
      return res.status(400).json({ error: 'No active OTP found. Please request a new OTP.' });
    }

    const record = rows[0];
    if (new Date(record.expires_at).getTime() <= Date.now()) {
      await query('UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1', [record.id]);
      return res.status(400).json({ error: 'This OTP has expired (5-minute limit). Please request a new OTP.' });
    }

    if (record.attempts >= record.max_attempts) {
      await query('UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1', [record.id]);
      return res.status(429).json({ error: 'Maximum verification attempts exceeded. Please request a new OTP.' });
    }

    let isMatch = false;
    if (channel === 'phone') {
      const extMatch = await verifyExternalSmsOtp({ toPhone: cleanTarget, otp: cleanOtp });
      if (extMatch !== null) {
        isMatch = extMatch;
      } else {
        isMatch = timingSafeEqualHex(record.otp_hash, hashOtp(cleanTarget, channel, purpose, cleanOtp));
      }
    } else {
      isMatch = timingSafeEqualHex(record.otp_hash, hashOtp(cleanTarget, channel, purpose, cleanOtp));
    }

    if (!isMatch) {
      const nextAttempts = record.attempts + 1;
      await query('UPDATE otp_verifications SET attempts = $1 WHERE id = $2', [nextAttempts, record.id]);
      const left = Math.max(0, record.max_attempts - nextAttempts);
      return res.status(400).json({
        error:
          left > 0
            ? `Incorrect OTP. ${left} attempt${left === 1 ? '' : 's'} remaining.`
            : 'Incorrect OTP. Maximum attempts reached; please request a new OTP.',
      });
    }

    // Consume OTP so it can never be reused
    await query('UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1', [record.id]);

    let updatedUser = null;
    if (purpose === 'verify' && req.user) {
      const col = channel === 'phone' ? 'is_phone_verified' : 'is_email_verified';
      const valCol = channel === 'phone' ? 'phone' : 'email';
      const { rows: uRows } = await query(
        `UPDATE users SET ${col} = TRUE, ${valCol} = COALESCE($1, ${valCol}), updated_at = NOW()
         WHERE id = $2 RETURNING *`,
        [cleanTarget, req.user.id]
      );
      updatedUser = sanitizeUser(uRows[0]);
    }

    const verificationToken = signOtpProofToken({ target: cleanTarget, channel });

    res.json({
      verified: true,
      channel,
      verificationToken,
      user: updatedUser,
      message: `${channel === 'email' ? 'Email' : 'Mobile number'} verified successfully!`,
    });
  } catch (err) {
    console.error('Verify OTP error:', err);
    res.status(500).json({ error: 'Failed to verify OTP' });
  }
});

// Registration with Full Name, Email, Mobile, Password, Confirm Password, DOB (18+), Gender, City, Profile Picture
router.post('/register', uploadMiddleware.single('profilePicture'), async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      password,
      confirmPassword,
      dob,
      gender,
      city,
      emailVerificationToken,
      phoneVerificationToken,
    } = req.body;

    if (!name || !email || !phone || !password || !confirmPassword || !dob || !gender || !city) {
      return res.status(400).json({
        error: 'Full Name, Email, Mobile Number, Password, Confirm Password, Date of Birth, Gender, and City are required.',
      });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Password and Confirm Password do not match' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const age = computeAge(dob);
    if (age === null || age < 18) {
      return res.status(400).json({ error: 'Strict 18+ requirement: You must be at least 18 years old to register.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPhone = normalizePhone(phone);
    if (!isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }
    if (!isValidPhone(cleanPhone)) {
      return res.status(400).json({ error: 'Invalid mobile number' });
    }

    const existing = await query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1) OR phone = $2',
      [cleanEmail, cleanPhone]
    );
    if (existing.rows.length) {
      return res.status(409).json({ error: 'An account with this email or mobile number already exists' });
    }

    const emailVerified = verifyOtpProofToken(emailVerificationToken, cleanEmail, 'email');
    const phoneVerified = verifyOtpProofToken(phoneVerificationToken, cleanPhone, 'phone');

    let avatarUrl = null;
    if (req.file) {
      avatarUrl = await resolveStoredFileUrl(req.file, 'avatars');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const { rows } = await query(
      `INSERT INTO users
        (name, email, phone, password_hash, role, dob, gender, city, avatar_url, is_email_verified, is_phone_verified, kyc_status)
       VALUES ($1, $2, $3, $4, 'customer', $5, $6, $7, $8, $9, $10, 'unsubmitted')
       RETURNING *`,
      [
        name.trim(),
        cleanEmail,
        cleanPhone,
        passwordHash,
        dob,
        gender,
        city.trim(),
        avatarUrl,
        emailVerified,
        phoneVerified,
      ]
    );

    const user = rows[0];
    const token = signToken(user);

    res.status(201).json({
      token,
      user: sanitizeUser(user),
      message: 'Registration completed successfully.',
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Failed to register user' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { identifier, email, password } = req.body;
    const loginId = (identifier || email || '').trim();
    if (!loginId || !password) {
      return res.status(400).json({ error: 'Email/mobile number and password are required' });
    }

    const normalizedPhone = normalizePhone(loginId);
    const { rows } = await query(
      'SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR phone = $1 OR phone = $2 LIMIT 1',
      [loginId, normalizedPhone]
    );
    if (!rows.length) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const user = rows[0];
    if (user.is_suspended) {
      return res.status(403).json({ error: 'Account suspended. Contact Find Me support.' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = signToken(user);
    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Login via Real Email OTP (sends to & matches against the user's entered email)
router.post('/login-otp', otpVerifyLimiter, async (req, res) => {
  try {
    const { email, otp } = req.body;
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanOtp = String(otp || '').trim();

    if (!isValidEmail(cleanEmail) || !cleanOtp) {
      return res.status(400).json({ error: 'Registered email and 6-digit OTP are required' });
    }

    const { rows: uRows } = await query('SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1', [cleanEmail]);
    if (!uRows.length) {
      return res.status(404).json({ error: 'No account found with that email address' });
    }
    const user = uRows[0];
    if (user.is_suspended) {
      return res.status(403).json({ error: 'Account suspended. Contact Find Me support.' });
    }

    const { rows: otpRows } = await query(
      `SELECT * FROM otp_verifications
       WHERE target = $1 AND channel = 'email' AND purpose = 'verify' AND consumed_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [cleanEmail]
    );
    if (!otpRows.length) {
      return res.status(400).json({ error: 'No active OTP found for this email. Please click Send OTP first.' });
    }
    const record = otpRows[0];
    if (new Date(record.expires_at).getTime() <= Date.now()) {
      await query('UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1', [record.id]);
      return res.status(400).json({ error: 'This OTP has expired (5-minute limit). Please request a new OTP.' });
    }
    if (record.attempts >= record.max_attempts) {
      await query('UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1', [record.id]);
      return res.status(429).json({ error: 'Maximum verification attempts exceeded. Please request a new OTP.' });
    }

    const expectedHash = hashOtp(cleanEmail, 'email', 'verify', cleanOtp);
    if (!timingSafeEqualHex(record.otp_hash, expectedHash)) {
      const nextAttempts = record.attempts + 1;
      await query('UPDATE otp_verifications SET attempts = $1 WHERE id = $2', [nextAttempts, record.id]);
      const left = Math.max(0, record.max_attempts - nextAttempts);
      return res.status(400).json({
        error: left > 0 ? `Incorrect OTP. ${left} attempt${left === 1 ? '' : 's'} remaining.` : 'Incorrect OTP. Maximum attempts reached.',
      });
    }

    await query('UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1', [record.id]);
    const { rows: updated } = await query(
      'UPDATE users SET is_email_verified = TRUE, updated_at = NOW() WHERE id = $1 RETURNING *',
      [user.id]
    );

    const token = signToken(updated[0]);
    res.json({ token, user: sanitizeUser(updated[0]), message: 'Email OTP verified. Logged in successfully!' });
  } catch (err) {
    console.error('Login OTP error:', err);
    res.status(500).json({ error: 'Email OTP login failed' });
  }
});

// Forgot Password -> Sends Real Email OTP (no dummy token hints!)
router.post('/forgot-password', otpSendLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid registered email address' });
    }
    const cleanEmail = String(email).trim().toLowerCase();

    const { rows } = await query('SELECT id, name, email FROM users WHERE LOWER(email) = LOWER($1)', [cleanEmail]);
    if (!rows.length) {
      return res.status(404).json({ error: 'No account found for that email address' });
    }
    const user = rows[0];

    const recent = await query(
      `SELECT EXTRACT(EPOCH FROM (NOW() - last_sent_at))::int AS elapsed_sec
       FROM otp_verifications
       WHERE target = $1 AND channel = 'email' AND purpose = 'password_reset'
       ORDER BY created_at DESC LIMIT 1`,
      [cleanEmail]
    );
    if (recent.rows.length && recent.rows[0].elapsed_sec < 60) {
      const wait = 60 - recent.rows[0].elapsed_sec;
      return res.status(429).json({
        error: `Please wait ${wait} seconds before requesting another password reset OTP.`,
        retryAfterSeconds: wait,
      });
    }

    await query(
      `UPDATE otp_verifications SET consumed_at = NOW()
       WHERE target = $1 AND channel = 'email' AND purpose = 'password_reset' AND consumed_at IS NULL`,
      [cleanEmail]
    );

    const otp = generateSecureOtp();
    const otpHash = hashOtp(cleanEmail, 'email', 'password_reset', otp);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    const { rows: inserted } = await query(
      `INSERT INTO otp_verifications (user_id, target, channel, purpose, otp_hash, expires_at)
       VALUES ($1, $2, 'email', 'password_reset', $3, $4) RETURNING id`,
      [user.id, cleanEmail, otpHash, expiresAt]
    );

    try {
      await sendOtpEmail({
        to: cleanEmail,
        otp,
        purpose: 'password_reset',
        recipientName: user.name,
      });
    } catch (deliveryErr) {
      await query('DELETE FROM otp_verifications WHERE id = $1', [inserted[0].id]);
      return res.status(deliveryErr.status || 502).json({ error: deliveryErr.message });
    }

    res.json({
      sent: true,
      message: `Password reset OTP sent to ${cleanEmail}. It expires in 5 minutes.`,
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Failed to process password reset' });
  }
});

// Reset Password via Verified Real Email OTP
router.post('/reset-password', otpVerifyLimiter, async (req, res) => {
  try {
    const { email, otp, newPassword, confirmPassword } = req.body;
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ error: 'Email, 6-digit OTP, and new password are required' });
    }
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const { rows } = await query(
      `SELECT * FROM otp_verifications
       WHERE target = $1 AND channel = 'email' AND purpose = 'password_reset' AND consumed_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [cleanEmail]
    );

    if (!rows.length) {
      return res.status(400).json({ error: 'No active password reset OTP found. Please request a new one.' });
    }
    const record = rows[0];
    if (new Date(record.expires_at).getTime() <= Date.now()) {
      await query('UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1', [record.id]);
      return res.status(400).json({ error: 'OTP expired. Please request a new password reset OTP.' });
    }
    if (record.attempts >= record.max_attempts) {
      await query('UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1', [record.id]);
      return res.status(429).json({ error: 'Too many failed attempts. Please request a new OTP.' });
    }

    const expectedHash = hashOtp(cleanEmail, 'email', 'password_reset', String(otp).trim());
    if (!timingSafeEqualHex(record.otp_hash, expectedHash)) {
      await query('UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = $1', [record.id]);
      return res.status(400).json({ error: 'Invalid verification OTP.' });
    }

    await query('UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1', [record.id]);
    const hash = await bcrypt.hash(newPassword, 10);
    await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE LOWER(email) = LOWER($2)', [
      hash,
      cleanEmail,
    ]);

    res.json({ message: 'Password reset successful. You can now log in with your new password.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

router.get('/me', authenticate, async (req, res) => {
  try {
    const [membership, kycRes, compRes] = await Promise.all([
      getActiveMembership(req.user.id),
      query(
        `SELECT id, legal_name, dob, id_type, id_number_masked, status, rejection_reason,
                provider_name, reviewed_at, created_at, updated_at
         FROM kyc_verifications
         WHERE user_id = $1
         ORDER BY created_at DESC LIMIT 1`,
        [req.user.id]
      ),
      query(
        `SELECT id, display_name, approval_status, is_verified, is_available
         FROM companion_profiles WHERE user_id = $1`,
        [req.user.id]
      ),
    ]);

    const kyc = kycRes.rows[0] || null;
    const accessStatus = {
      emailVerified: Boolean(req.user.is_email_verified),
      phoneVerified: Boolean(req.user.is_phone_verified),
      activeSubscription: Boolean(membership),
      kycApproved: req.user.kyc_status === 'approved',
      canConnect:
        req.user.role === 'admin' ||
        req.user.role === 'companion' ||
        Boolean(membership),
      fullAccess:
        req.user.role === 'admin' ||
        req.user.role === 'companion' ||
        (Boolean(req.user.is_email_verified) &&
          Boolean(req.user.is_phone_verified) &&
          Boolean(membership) &&
          req.user.kyc_status === 'approved'),
    };

    res.json({
      user: req.user,
      supabaseUser: req.supabaseUser || null,
      membership,
      kyc,
      companionProfile: compRes.rows[0] || null,
      accessStatus,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

// Sync Supabase-authenticated user profile metadata & optional avatar to local users table
router.post('/sync', authenticate, uploadMiddleware.single('profilePicture'), async (req, res) => {
  try {
    const { name, phone, dob, gender, city, bio } = req.body || {};

    if (dob) {
      const age = computeAge(dob);
      if (age === null || age < 18) {
        return res.status(400).json({ error: 'Strict 18+ requirement: You must be at least 18 years old.' });
      }
    }

    const cleanPhone = phone ? normalizePhone(phone) : null;
    if (cleanPhone && !isValidPhone(cleanPhone)) {
      return res.status(400).json({ error: 'Invalid mobile number' });
    }
    if (gender && !['male', 'female', 'non-binary'].includes(gender)) {
      return res.status(400).json({ error: 'Invalid gender selection' });
    }

    let avatarUrl = req.user.avatar_url;
    if (req.file) {
      avatarUrl = await resolveStoredFileUrl(req.file, 'avatars');
    }

    const { rows } = await query(
      `UPDATE users
       SET name = COALESCE($1, name),
           phone = COALESCE($2, phone),
           dob = COALESCE($3::date, dob),
           gender = COALESCE($4, gender),
           city = COALESCE($5, city),
           bio = COALESCE($6, bio),
           avatar_url = $7,
           updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [
        name?.trim() || null,
        cleanPhone || null,
        dob || null,
        gender || null,
        city?.trim() || null,
        bio ?? null,
        avatarUrl,
        req.user.id,
      ]
    );

    res.json({ user: sanitizeUser(rows[0]), supabaseUser: req.supabaseUser || null });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'This mobile number is already linked to another account.' });
    }
    console.error('Auth sync error:', err);
    res.status(500).json({ error: 'Failed to sync user profile' });
  }
});

router.put('/profile', authenticate, uploadMiddleware.single('avatar'), async (req, res) => {
  try {
    const { name, city, bio, gender, dob } = req.body;
    let avatarUrl = req.user.avatar_url;
    if (req.file) {
      avatarUrl = await resolveStoredFileUrl(req.file, 'avatars');
    }

    const { rows } = await query(
      `UPDATE users
       SET name = COALESCE($1, name),
           city = COALESCE($2, city),
           bio = COALESCE($3, bio),
           gender = COALESCE($4, gender),
           dob = COALESCE($5::date, dob),
           avatar_url = $6,
           updated_at = NOW()
       WHERE id = $7
       RETURNING *`,
      [name?.trim() || null, city?.trim() || null, bio ?? null, gender || null, dob || null, avatarUrl, req.user.id]
    );

    res.json({ user: sanitizeUser(rows[0]) });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

export default router;
