import express from 'express';
import path from 'path';
import fs from 'fs';
import { query, withTransaction } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { privateKycRoot } from '../middleware/upload.js';
import { createNotification } from '../utils/notify.js';
import { formatBookingForViewer } from '../services/meetupVerificationService.js';

const router = express.Router();

router.use(authenticate, requireRole('admin'));

router.get('/overview', async (_req, res) => {
  try {
    await query(`UPDATE user_memberships SET status = 'expired' WHERE status = 'active' AND expires_at <= NOW()`);

    const [users, verifiedUsers, comps, pendingComps, pendingKyc, activeSubs, bookings, payments, reports] =
      await Promise.all([
        query('SELECT COUNT(*)::int AS total FROM users'),
        query(
          `SELECT COUNT(*) FILTER (WHERE is_email_verified = TRUE)::int AS email_verified,
                  COUNT(*) FILTER (WHERE is_phone_verified = TRUE)::int AS phone_verified
           FROM users`
        ),
        query(`SELECT COUNT(*)::int AS total FROM companion_profiles WHERE approval_status = 'approved'`),
        query(`SELECT COUNT(*)::int AS total FROM companion_profiles WHERE approval_status = 'pending'`),
        query(`SELECT COUNT(*)::int AS total FROM kyc_verifications WHERE status = 'pending'`),
        query(`SELECT COUNT(*)::int AS total FROM user_memberships WHERE status = 'active' AND expires_at > NOW()`),
        query('SELECT COUNT(*)::int AS total FROM bookings'),
        query(
          `SELECT
             COALESCE(SUM(amount_inr) FILTER (WHERE status = 'verified'), 0)::int AS total_revenue,
             COALESCE(SUM(amount_inr) FILTER (WHERE status = 'verified' AND payment_type = 'membership'), 0)::int AS subscription_revenue,
             COALESCE(SUM(amount_inr) FILTER (WHERE status = 'verified' AND payment_type = 'booking'), 0)::int AS booking_revenue,
             COUNT(*) FILTER (WHERE status = 'verified')::int AS verified_tx_count,
             COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_tx_count
           FROM payments`
        ),
        query(`SELECT COUNT(*)::int AS total FROM reports_blocks WHERE status = 'open'`),
      ]);

    res.json({
      stats: {
        totalUsers: users.rows[0].total,
        emailVerifiedUsers: verifiedUsers.rows[0].email_verified,
        phoneVerifiedUsers: verifiedUsers.rows[0].phone_verified,
        approvedCompanions: comps.rows[0].total,
        pendingApprovals: pendingComps.rows[0].total,
        pendingKycCount: pendingKyc.rows[0].total,
        activeSubscriptions: activeSubs.rows[0].total,
        totalBookings: bookings.rows[0].total,
        verifiedRevenueInr: payments.rows[0].total_revenue,
        subscriptionRevenueInr: payments.rows[0].subscription_revenue,
        bookingRevenueInr: payments.rows[0].booking_revenue,
        verifiedTxCount: payments.rows[0].verified_tx_count,
        failedTxCount: payments.rows[0].failed_tx_count,
        openReports: reports.rows[0].total,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load admin overview' });
  }
});

// KYC Verification Queue & Secure Private Document Streaming
router.get('/kyc', async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT k.id, k.user_id, k.legal_name, k.dob, k.id_type, k.id_number_masked,
              k.document_path, k.selfie_path, k.status, k.rejection_reason,
              k.provider_name, k.reviewed_at, k.created_at,
              u.name AS account_name, u.email, u.phone, u.is_email_verified, u.is_phone_verified
       FROM kyc_verifications k
       JOIN users u ON u.id = k.user_id
       ORDER BY CASE WHEN k.status = 'pending' THEN 0 ELSE 1 END, k.created_at DESC`
    );
    res.json({
      kycApplications: rows.map((r) => ({
        ...r,
        has_document: Boolean(r.document_path),
        has_selfie: Boolean(r.selfie_path),
        document_path: undefined,
        selfie_path: undefined,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load KYC applications' });
  }
});

router.get('/kyc/:id/document/:kind', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const kind = req.params.kind === 'selfie' ? 'selfie_path' : 'document_path';
    const { rows } = await query(`SELECT ${kind} AS file_name FROM kyc_verifications WHERE id = $1`, [id]);
    if (!rows.length || !rows[0].file_name) {
      return res.status(404).json({ error: 'KYC file not found' });
    }

    const safeBase = path.basename(rows[0].file_name);
    const fullPath = path.resolve(privateKycRoot, safeBase);
    if (!fullPath.startsWith(privateKycRoot) || !fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'KYC file missing on disk' });
    }
    res.sendFile(fullPath);
  } catch (err) {
    res.status(500).json({ error: 'Failed to stream KYC document' });
  }
});

router.patch('/kyc/:id/review', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status, rejection_reason } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Status must be approved or rejected' });
    }
    if (status === 'rejected' && !rejection_reason?.trim()) {
      return res.status(400).json({ error: 'Rejection reason is required when rejecting KYC' });
    }

    const updated = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `UPDATE kyc_verifications
         SET status = $1::varchar,
             rejection_reason = $2::text,
             reviewed_by = $3,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE id = $4
         RETURNING id, user_id, legal_name, id_type, id_number_masked, status, rejection_reason, reviewed_at`,
        [status, status === 'rejected' ? rejection_reason.trim() : null, req.user.id, id]
      );
      if (!rows.length) {
        throw Object.assign(new Error('KYC application not found'), { status: 404 });
      }
      await client.query(`UPDATE users SET kyc_status = $1, updated_at = NOW() WHERE id = $2`, [
        status,
        rows[0].user_id,
      ]);
      return rows[0];
    });

    await createNotification({
      userId: updated.user_id,
      type: 'kyc_review',
      title: `KYC Verification ${status.toUpperCase()}`,
      body:
        status === 'approved'
          ? 'Your Government ID KYC has been approved! All member features are unlocked once your subscription is active.'
          : `Your KYC was rejected: ${updated.rejection_reason}. You may resubmit corrected documents from your dashboard.`,
      link: '/dashboard',
    });

    res.json({ kyc: updated });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to review KYC' });
  }
});

// Subscriptions list
router.get('/subscriptions', async (_req, res) => {
  try {
    await query(`UPDATE user_memberships SET status = 'expired' WHERE status = 'active' AND expires_at <= NOW()`);
    const { rows } = await query(
      `SELECT um.*, u.name AS user_name, u.email AS user_email, u.phone AS user_phone,
              mp.name AS plan_name, mp.price_inr, mp.duration_days,
              GREATEST(0, CEIL(EXTRACT(EPOCH FROM (um.expires_at - NOW())) / 86400))::int AS remaining_days
       FROM user_memberships um
       JOIN users u ON u.id = um.user_id
       JOIN membership_plans mp ON mp.id = um.plan_id
       ORDER BY um.starts_at DESC LIMIT 200`
    );
    res.json({ subscriptions: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load subscriptions' });
  }
});

// Companion Verification & Management
router.get('/companions', async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT cp.*, u.name AS user_name, u.email, u.phone, u.is_suspended, c.name AS city_name
       FROM companion_profiles cp
       JOIN users u ON u.id = cp.user_id
       LEFT JOIN cities c ON c.id = cp.city_id
       ORDER BY CASE
         WHEN cp.is_verified = FALSE AND cp.is_demo = FALSE THEN 0
         WHEN cp.approval_status = 'pending' THEN 1
         ELSE 2
       END, cp.created_at DESC`
    );
    res.json({ companions: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load companion applications' });
  }
});

router.patch('/companions/:id/review', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { approval_status, is_verified, rejection_reason } = req.body;
    if (!['approved', 'rejected', 'pending'].includes(approval_status)) {
      return res.status(400).json({ error: 'Invalid approval status' });
    }

    const { rows } = await query(
      `UPDATE companion_profiles
       SET approval_status = $1::varchar,
           is_verified = COALESCE($2::boolean, CASE WHEN $1::varchar = 'approved' AND is_demo = FALSE THEN TRUE ELSE FALSE END),
           rejection_reason = $3::text,
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [approval_status, is_verified ?? null, rejection_reason || null, id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Companion not found' });

    const comp = rows[0];
    await createNotification({
      userId: comp.user_id,
      type: 'partner_review',
      title: `Partner Application ${approval_status.toUpperCase()}`,
      body:
        approval_status === 'approved'
          ? 'Congratulations! Your ID verification is approved and your companion profile is now live.'
          : `Your partner application status changed to ${approval_status}. ${rejection_reason || ''}`,
      link: '/partner-dashboard',
    });

    res.json({ companion: comp });
  } catch (err) {
    res.status(500).json({ error: 'Failed to review companion' });
  }
});

// Users Management
router.get('/users', async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.dob, u.gender, u.is_email_verified, u.is_phone_verified,
              u.kyc_status, u.city, u.is_suspended, u.created_at,
              (SELECT mp.name FROM user_memberships um JOIN membership_plans mp ON mp.id = um.plan_id
               WHERE um.user_id = u.id AND um.status = 'active' AND um.expires_at > NOW()
               ORDER BY um.expires_at DESC LIMIT 1) AS active_plan_name
       FROM users u ORDER BY u.created_at DESC`
    );
    res.json({ users: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load users' });
  }
});

router.patch('/users/:id/suspend', async (req, res) => {
  try {
    const userId = Number(req.params.id);
    if (userId === req.user.id) {
      return res.status(400).json({ error: 'You cannot suspend your own admin account' });
    }
    const { is_suspended } = req.body;
    const { rows } = await query(
      'UPDATE users SET is_suspended = $1, updated_at = NOW() WHERE id = $2 RETURNING id, name, email, role, is_suspended',
      [Boolean(is_suspended), userId]
    );
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    res.json({ user: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update user status' });
  }
});

// Bookings & Payments
router.get('/bookings', async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT b.*, cu.name AS customer_name, cu.email AS customer_email, cp.display_name AS companion_name
       FROM bookings b
       JOIN users cu ON cu.id = b.customer_id
       JOIN companion_profiles cp ON cp.id = b.companion_id
       ORDER BY b.created_at DESC LIMIT 100`
    );
    res.json({ bookings: rows.map((b) => formatBookingForViewer(b, 'admin')) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load bookings' });
  }
});

router.get('/payments', async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT p.*, u.name AS user_name, u.email AS user_email, b.booking_code, mp.name AS plan_name
       FROM payments p
       JOIN users u ON u.id = p.user_id
       LEFT JOIN bookings b ON b.id = p.booking_id
       LEFT JOIN membership_plans mp ON mp.id = p.membership_plan_id
       ORDER BY p.created_at DESC LIMIT 100`
    );
    res.json({ payments: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load payments' });
  }
});

// Reports & Blocks
router.get('/reports', async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT rb.*, rep.name AS reporter_name, rep.email AS reporter_email,
              tgt.name AS target_name, tgt.email AS target_email, tgt.is_suspended AS target_suspended
       FROM reports_blocks rb
       JOIN users rep ON rep.id = rb.reporter_id
       JOIN users tgt ON tgt.id = rb.target_user_id
       ORDER BY rb.created_at DESC`
    );
    res.json({ reports: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load reports' });
  }
});

router.patch('/reports/:id', async (req, res) => {
  try {
    const { status, admin_notes } = req.body;
    const { rows } = await query(
      'UPDATE reports_blocks SET status = $1, admin_notes = COALESCE($2, admin_notes) WHERE id = $3 RETURNING *',
      [status, admin_notes || null, Number(req.params.id)]
    );
    res.json({ report: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update report' });
  }
});

// Cities CRUD
router.get('/cities', async (_req, res) => {
  const { rows } = await query('SELECT * FROM cities ORDER BY sort_order ASC, name ASC');
  res.json({ cities: rows });
});

router.post('/cities', async (req, res) => {
  try {
    const { name, slug, state, tagline, popular_spots } = req.body;
    const cleanSlug = (slug || name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
    const { rows } = await query(
      `INSERT INTO cities (name, slug, state, tagline, popular_spots)
       VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING *`,
      [name.trim(), cleanSlug, state || '', tagline || '', JSON.stringify(popular_spots || [])]
    );
    res.status(201).json({ city: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add city' });
  }
});

router.put('/cities/:id', async (req, res) => {
  try {
    const { name, state, tagline, is_active } = req.body;
    const { rows } = await query(
      `UPDATE cities SET name = COALESCE($1, name), state = COALESCE($2, state),
       tagline = COALESCE($3, tagline), is_active = COALESCE($4, is_active)
       WHERE id = $5 RETURNING *`,
      [name || null, state || null, tagline || null, is_active ?? null, Number(req.params.id)]
    );
    res.json({ city: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update city' });
  }
});

// Activities CRUD
router.get('/activities', async (_req, res) => {
  const { rows } = await query('SELECT * FROM activities ORDER BY sort_order ASC, name ASC');
  res.json({ activities: rows });
});

router.post('/activities', async (req, res) => {
  try {
    const { name, slug, icon, description, default_min_price } = req.body;
    const cleanSlug = (slug || name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
    const { rows } = await query(
      `INSERT INTO activities (name, slug, icon, description, default_min_price)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [name.trim(), cleanSlug, icon || 'Sparkles', description || '', Number(default_min_price || 299)]
    );
    res.status(201).json({ activity: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create activity' });
  }
});

router.put('/activities/:id', async (req, res) => {
  try {
    const { name, description, default_min_price, is_active } = req.body;
    const { rows } = await query(
      `UPDATE activities SET name = COALESCE($1, name), description = COALESCE($2, description),
       default_min_price = COALESCE($3, default_min_price), is_active = COALESCE($4, is_active)
       WHERE id = $5 RETURNING *`,
      [name || null, description || null, default_min_price ?? null, is_active ?? null, Number(req.params.id)]
    );
    res.json({ activity: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update activity' });
  }
});

// Platform Pricing & Safety Settings
router.get('/settings', async (_req, res) => {
  const { rows } = await query('SELECT key, value FROM platform_settings');
  res.json({ settings: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
});

router.put('/settings', async (req, res) => {
  try {
    const { key, value } = req.body;
    if (!key || !value) return res.status(400).json({ error: 'Setting key and value are required' });
    await query(
      `INSERT INTO platform_settings (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, JSON.stringify(value)]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save settings' });
  }
});

// Membership Plans
router.get('/plans', async (_req, res) => {
  const { rows } = await query('SELECT * FROM membership_plans ORDER BY price_inr ASC');
  res.json({ plans: rows });
});

router.post('/plans', async (req, res) => {
  try {
    const { name, slug, price_inr, duration_days, description, features } = req.body;
    const cleanSlug = (slug || name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
    const { rows } = await query(
      `INSERT INTO membership_plans (name, slug, price_inr, duration_days, description, features)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb) RETURNING *`,
      [name.trim(), cleanSlug, Number(price_inr), Number(duration_days || 365), description || '', JSON.stringify(features || [])]
    );
    res.status(201).json({ plan: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create membership plan' });
  }
});

router.put('/plans/:id', async (req, res) => {
  try {
    const { name, price_inr, duration_days, description, is_active } = req.body;
    const { rows } = await query(
      `UPDATE membership_plans SET name = COALESCE($1, name), price_inr = COALESCE($2, price_inr),
       duration_days = COALESCE($3, duration_days), description = COALESCE($4, description),
       is_active = COALESCE($5, is_active) WHERE id = $6 RETURNING *`,
      [name || null, price_inr ?? null, duration_days ?? null, description || null, is_active ?? null, Number(req.params.id)]
    );
    res.json({ plan: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update membership plan' });
  }
});

// FAQs CRUD
router.get('/faqs', async (_req, res) => {
  const { rows } = await query('SELECT * FROM faqs ORDER BY sort_order ASC, id ASC');
  res.json({ faqs: rows });
});

router.post('/faqs', async (req, res) => {
  try {
    const { question, answer, category, sort_order } = req.body;
    const { rows } = await query(
      'INSERT INTO faqs (question, answer, category, sort_order) VALUES ($1, $2, $3, $4) RETURNING *',
      [question.trim(), answer.trim(), category || 'General', Number(sort_order || 10)]
    );
    res.status(201).json({ faq: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add FAQ' });
  }
});

router.put('/faqs/:id', async (req, res) => {
  try {
    const { question, answer, category, is_active } = req.body;
    const { rows } = await query(
      `UPDATE faqs SET question = COALESCE($1, question), answer = COALESCE($2, answer),
       category = COALESCE($3, category), is_active = COALESCE($4, is_active)
       WHERE id = $5 RETURNING *`,
      [question || null, answer || null, category || null, is_active ?? null, Number(req.params.id)]
    );
    res.json({ faq: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update FAQ' });
  }
});

router.delete('/faqs/:id', async (req, res) => {
  await query('DELETE FROM faqs WHERE id = $1', [Number(req.params.id)]);
  res.json({ ok: true });
});

export default router;
