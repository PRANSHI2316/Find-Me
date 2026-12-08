import jwt from 'jsonwebtoken';
import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify } from 'jose';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { getActiveSubscription } from '../services/subscriptionService.js';

let cachedJwks = null;
let cachedJwksUrl = '';

function getSupabaseIssuer() {
  if (!env.supabaseUrl) {
    throw new Error('SUPABASE_URL is not configured on the backend');
  }
  return `${env.supabaseUrl}/auth/v1`;
}

function getSupabaseJwks() {
  const issuer = getSupabaseIssuer();
  const jwksUrl = `${issuer}/.well-known/jwks.json`;
  if (!cachedJwks || cachedJwksUrl !== jwksUrl) {
    cachedJwks = createRemoteJWKSet(new URL(jwksUrl));
    cachedJwksUrl = jwksUrl;
  }
  return cachedJwks;
}

export async function verifySupabaseAccessToken(token) {
  if (!token || typeof token !== 'string') {
    throw new Error('Missing access token');
  }

  const issuer = getSupabaseIssuer();
  const header = decodeProtectedHeader(token);

  let payload;
  if (header.alg === 'HS256') {
    if (!env.supabaseJwtSecret) {
      throw new Error('SUPABASE_JWT_SECRET is required to verify HS256 Supabase tokens');
    }
    const secretKey = new TextEncoder().encode(env.supabaseJwtSecret);
    ({ payload } = await jwtVerify(token, secretKey, {
      issuer,
      audience: 'authenticated',
      algorithms: ['HS256'],
    }));
  } else {
    ({ payload } = await jwtVerify(token, getSupabaseJwks(), {
      issuer,
      audience: 'authenticated',
    }));
  }

  if (!payload?.sub || typeof payload.sub !== 'string') {
    throw new Error('Supabase token missing subject claim');
  }

  return payload;
}

const USER_SELECT_COLUMNS = `
  id, supabase_uid, name, email, phone, role, dob, gender,
  is_email_verified, is_phone_verified, kyc_status,
  avatar_url, city, bio, is_suspended, created_at
`;

function parseValidDob(rawDob) {
  if (!rawDob || typeof rawDob !== 'string') return null;
  const trimmed = rawDob.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? null : trimmed;
}

export async function resolveUserFromClaims(claims) {
  const supabaseUid = claims.sub;
  const cleanEmail = claims.email ? String(claims.email).trim().toLowerCase() : null;
  const emailConfirmed = Boolean(claims.email_verified);
  const metadata = claims.user_metadata && typeof claims.user_metadata === 'object' ? claims.user_metadata : {};

  // 1. Lookup by verified Supabase user UUID
  const byUid = await query(`SELECT ${USER_SELECT_COLUMNS} FROM users WHERE supabase_uid = $1`, [supabaseUid]);
  if (byUid.rows.length) {
    const existing = byUid.rows[0];
    if (emailConfirmed && !existing.is_email_verified) {
      const updated = await query(
        `UPDATE users SET is_email_verified = TRUE, updated_at = NOW() WHERE id = $1 RETURNING ${USER_SELECT_COLUMNS}`,
        [existing.id]
      );
      return updated.rows[0];
    }
    return existing;
  }

  // 2. Link an existing local user with matching email (only if unlinked)
  if (cleanEmail) {
    const linked = await query(
      `UPDATE users
       SET supabase_uid = $1,
           is_email_verified = is_email_verified OR $2,
           updated_at = NOW()
       WHERE LOWER(email) = LOWER($3) AND supabase_uid IS NULL
       RETURNING ${USER_SELECT_COLUMNS}`,
      [supabaseUid, emailConfirmed, cleanEmail]
    );
    if (linked.rows.length) {
      return linked.rows[0];
    }
  }

  // 3. Auto-provision local user row for new Supabase Auth user
  const fallbackName = cleanEmail ? cleanEmail.split('@')[0] : 'Find Me User';
  const name = String(metadata.full_name || metadata.name || fallbackName).trim().slice(0, 120);
  const rawPhone = String(claims.phone || metadata.phone || '').trim();
  const phone = rawPhone || null;
  const dob = parseValidDob(metadata.dob);
  const gender = ['male', 'female', 'non-binary'].includes(metadata.gender) ? metadata.gender : null;
  const city = metadata.city ? String(metadata.city).trim().slice(0, 80) : null;
  const avatarUrl = metadata.avatar_url ? String(metadata.avatar_url).trim() : null;
  const emailToStore = cleanEmail || `${supabaseUid}@supabase.local`;

  try {
    const inserted = await query(
      `INSERT INTO users
        (supabase_uid, name, email, phone, password_hash, role, dob, gender, city, avatar_url, is_email_verified, kyc_status)
       VALUES ($1, $2, $3, $4, 'supabase_auth_managed', 'customer', $5, $6, $7, $8, $9, 'unsubmitted')
       ON CONFLICT (supabase_uid) DO UPDATE SET updated_at = NOW()
       RETURNING ${USER_SELECT_COLUMNS}`,
      [supabaseUid, name, emailToStore, phone, dob, gender, city, avatarUrl, emailConfirmed]
    );
    return inserted.rows[0];
  } catch (err) {
    // Retry without phone if another legacy account already owns that phone number
    if (err.code === '23505' && phone) {
      const inserted = await query(
        `INSERT INTO users
          (supabase_uid, name, email, phone, password_hash, role, dob, gender, city, avatar_url, is_email_verified, kyc_status)
         VALUES ($1, $2, $3, NULL, 'supabase_auth_managed', 'customer', $4, $5, $6, $7, $8, 'unsubmitted')
         ON CONFLICT (supabase_uid) DO UPDATE SET updated_at = NOW()
         RETURNING ${USER_SELECT_COLUMNS}`,
        [supabaseUid, name, emailToStore, dob, gender, city, avatarUrl, emailConfirmed]
      );
      return inserted.rows[0];
    }
    throw err;
  }
}

export async function authenticateToken(token) {
  const claims = await verifySupabaseAccessToken(token);
  const user = await resolveUserFromClaims(claims);
  return {
    claims,
    user,
    supabaseUser: {
      id: claims.sub,
      email: claims.email || user.email,
      phone: claims.phone || user.phone || null,
      sessionId: claims.session_id || null,
      provider: claims.app_metadata?.provider || 'email',
    },
  };
}

export function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, email: user.email },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export function signOtpProofToken({ target, channel }) {
  return jwt.sign(
    { type: 'otp_proof', target: String(target).trim().toLowerCase(), channel },
    env.jwtSecret,
    { expiresIn: '30m' }
  );
}

export function verifyOtpProofToken(token, expectedTarget, expectedChannel) {
  if (!token) return false;
  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    return (
      decoded.type === 'otp_proof' &&
      decoded.channel === expectedChannel &&
      decoded.target === String(expectedTarget).trim().toLowerCase()
    );
  } catch {
    return false;
  }
}

export async function getActiveMembership(userId) {
  return getActiveSubscription(userId);
}

export async function requireActiveSubscription(req, res, next) {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (req.user.role === 'admin' || req.user.role === 'companion') {
      return next();
    }

    const subscription = await getActiveSubscription(req.user.id);
    if (!subscription) {
      return res.status(403).json({
        error: 'Active subscription required. Please subscribe to a plan before connecting or messaging companions.',
        code: 'SUBSCRIPTION_REQUIRED',
        redirectTo: '/plans',
      });
    }

    req.membership = subscription;
    next();
  } catch (err) {
    res.status(500).json({ error: 'Failed to verify active subscription' });
  }
}

export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { user, supabaseUser, claims } = await authenticateToken(token);
    if (!user) {
      return res.status(401).json({ error: 'User account not found' });
    }
    if (user.is_suspended) {
      return res.status(403).json({ error: 'Your account has been suspended. Contact support.' });
    }

    req.user = user;
    req.supabaseUser = supabaseUser;
    req.authClaims = claims;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired Supabase access token' });
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) return next();

    const { user, supabaseUser, claims } = await authenticateToken(token);
    if (user && !user.is_suspended) {
      req.user = user;
      req.supabaseUser = supabaseUser;
      req.authClaims = claims;
    }
  } catch {
    // Ignore invalid optional token
  }
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action' });
    }
    next();
  };
}

export async function requireFullMemberAccess(req, res, next) {
  try {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (req.user.role === 'admin' || req.user.role === 'companion') return next();

    const membership = await getActiveMembership(req.user.id);
    const missing = [];
    if (!req.user.is_email_verified) missing.push('Verify your email via OTP');
    if (!req.user.is_phone_verified) missing.push('Verify your mobile number via OTP');
    if (!membership) missing.push('Activate a subscription plan');
    if (req.user.kyc_status !== 'approved') missing.push('Complete & obtain Government ID KYC approval');

    if (missing.length > 0) {
      return res.status(403).json({
        error: `Account verification required before using this feature: ${missing.join(', ')}.`,
        accessRequirements: {
          emailVerified: req.user.is_email_verified,
          phoneVerified: req.user.is_phone_verified,
          activeSubscription: Boolean(membership),
          kycStatus: req.user.kyc_status,
        },
      });
    }
    req.membership = membership;
    next();
  } catch (err) {
    res.status(500).json({ error: 'Failed to verify member access status' });
  }
}
