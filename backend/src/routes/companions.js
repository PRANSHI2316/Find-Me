import express from 'express';
import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../config/db.js';
import { authenticate, optionalAuth, requireRole } from '../middleware/auth.js';
import { uploadMiddleware, resolveStoredFileUrl } from '../middleware/upload.js';
import { createNotification } from '../utils/notify.js';
import {
  dispatchMeetupPinAlerts,
  ensureMeetupCheckinCodes,
  formatBookingForViewer,
} from '../services/meetupVerificationService.js';

const router = express.Router();

function computeAge(dobStr) {
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return null;
  const diff = Date.now() - dob.getTime();
  return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
}

// Browse & Filter Companions
router.get('/', optionalAuth, async (req, res) => {
  try {
    const {
      gender,
      city,
      activity,
      minAge,
      maxAge,
      minPrice,
      maxPrice,
      interest,
      available,
      verified,
      search,
      sort = 'popular',
    } = req.query;

    const conditions = [`cp.approval_status = 'approved'`, `u.is_suspended = FALSE`];
    const params = [];

    if (gender && ['female', 'male', 'non-binary'].includes(gender)) {
      params.push(gender);
      conditions.push(`cp.gender = $${params.length}`);
    }
    if (city) {
      params.push(city.toLowerCase());
      conditions.push(`(LOWER(c.slug) = $${params.length} OR LOWER(c.name) = $${params.length})`);
    }
    if (minAge) {
      params.push(Math.max(18, Number(minAge)));
      conditions.push(`cp.age >= $${params.length}`);
    }
    if (maxAge) {
      params.push(Number(maxAge));
      conditions.push(`cp.age <= $${params.length}`);
    }
    if (minPrice) {
      params.push(Number(minPrice));
      conditions.push(`cp.starting_price >= $${params.length}`);
    }
    if (maxPrice) {
      params.push(Number(maxPrice));
      conditions.push(`cp.starting_price <= $${params.length}`);
    }
    if (available === 'true') {
      conditions.push(`cp.is_available = TRUE`);
    }
    if (verified === 'true') {
      conditions.push(`cp.is_verified = TRUE`);
    }
    if (interest) {
      params.push(`%${interest.trim()}%`);
      conditions.push(`cp.interests::text ILIKE $${params.length}`);
    }
    if (search) {
      params.push(`%${search.trim()}%`);
      conditions.push(
        `(cp.display_name ILIKE $${params.length} OR cp.headline ILIKE $${params.length} OR cp.bio ILIKE $${params.length} OR cp.interests::text ILIKE $${params.length})`
      );
    }
    if (activity) {
      params.push(activity.toLowerCase());
      conditions.push(
        `EXISTS (
          SELECT 1 FROM companion_activities ca
          JOIN activities a ON a.id = ca.activity_id
          WHERE ca.companion_id = cp.id AND ca.is_enabled = TRUE
          AND (LOWER(a.slug) = $${params.length} OR LOWER(a.name) = $${params.length})
        )`
      );
    }

    let orderBy = 'cp.is_demo ASC, cp.is_verified DESC, cp.popularity_score DESC, cp.created_at DESC';
    if (sort === 'recent') orderBy = 'cp.is_demo ASC, cp.created_at DESC';
    else if (sort === 'price_asc') orderBy = 'cp.starting_price ASC, cp.is_demo ASC, cp.popularity_score DESC';
    else if (sort === 'price_desc') orderBy = 'cp.starting_price DESC, cp.is_demo ASC, cp.popularity_score DESC';

    const sql = `
      SELECT cp.id, cp.user_id, cp.display_name, cp.age, cp.gender, cp.headline, cp.bio,
             cp.interests, cp.languages, cp.photos, cp.is_verified, cp.is_demo, cp.is_available,
             cp.starting_price, cp.rating_avg, cp.review_count, cp.popularity_score, cp.created_at,
             c.id AS city_id, c.name AS city_name, c.slug AS city_slug,
             COALESCE(
               (SELECT json_agg(json_build_object(
                 'activity_id', a.id, 'name', a.name, 'slug', a.slug, 'price_inr', ca.price_inr, 'duration_label', ca.duration_label
               ) ORDER BY ca.price_inr ASC)
               FROM companion_activities ca
               JOIN activities a ON a.id = ca.activity_id
               WHERE ca.companion_id = cp.id AND ca.is_enabled = TRUE),
               '[]'::json
             ) AS activities
      FROM companion_profiles cp
      JOIN users u ON u.id = cp.user_id
      LEFT JOIN cities c ON c.id = cp.city_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY ${orderBy}
    `;

    const { rows } = await query(sql, params);

    let favSet = new Set();
    if (req.user) {
      const favs = await query('SELECT companion_id FROM favourites WHERE user_id = $1', [req.user.id]);
      favSet = new Set(favs.rows.map((f) => f.companion_id));
    }

    res.json({
      companions: rows.map((r) => ({ ...r, is_favourited: favSet.has(r.id) })),
      total: rows.length,
    });
  } catch (err) {
    console.error('List companions error:', err);
    res.status(500).json({ error: 'Failed to load companions' });
  }
});

// Partner Self Profile & Dashboard Data (must come before /:id)
router.get('/me/profile', authenticate, requireRole('companion', 'admin'), async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT cp.*, c.name AS city_name, c.slug AS city_slug
       FROM companion_profiles cp
       LEFT JOIN cities c ON c.id = cp.city_id
       WHERE cp.user_id = $1`,
      [req.user.id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Partner profile not found' });
    }
    const profile = rows[0];

    const [actsRes, bookingsRes, earningsRes] = await Promise.all([
      query(
        `SELECT ca.*, a.name, a.slug, a.icon
         FROM companion_activities ca
         JOIN activities a ON a.id = ca.activity_id
         WHERE ca.companion_id = $1
         ORDER BY a.sort_order ASC`,
        [profile.id]
      ),
      query(
        `SELECT b.*, u.name AS customer_name, u.avatar_url AS customer_avatar, u.city AS customer_city
         FROM bookings b
         JOIN users u ON u.id = b.customer_id
         WHERE b.companion_id = $1
         ORDER BY b.created_at DESC`,
        [profile.id]
      ),
      query(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'completed' THEN activity_price_inr ELSE 0 END), 0)::int AS completed_earnings,
           COALESCE(SUM(CASE WHEN status IN ('accepted', 'completed') THEN activity_price_inr ELSE 0 END), 0)::int AS projected_earnings,
           COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_count,
           COUNT(*) FILTER (WHERE status = 'accepted')::int AS accepted_count,
           COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_count
         FROM bookings WHERE companion_id = $1`,
        [profile.id]
      ),
    ]);

    const formattedBookings = await Promise.all(
      bookingsRes.rows.map(async (b) => {
        let row = b;
        if (b.status === 'accepted' && b.payment_status === 'paid' && (!b.customer_checkin_otp || !b.companion_checkin_otp)) {
          const ensured = await ensureMeetupCheckinCodes(null, b.id);
          if (ensured.booking) row = { ...b, ...ensured.booking };
          if (ensured.generated && ensured.dispatchPayload) {
            dispatchMeetupPinAlerts(ensured.dispatchPayload).catch(() => {});
          }
        }
        return formatBookingForViewer(row, 'partner');
      })
    );

    res.json({
      profile,
      activities: actsRes.rows,
      bookings: formattedBookings,
      stats: earningsRes.rows[0],
    });
  } catch (err) {
    console.error('Partner me profile error:', err);
    res.status(500).json({ error: 'Failed to load partner dashboard' });
  }
});

router.put(
  '/me/profile',
  authenticate,
  requireRole('companion', 'admin'),
  uploadMiddleware.fields([{ name: 'photos', maxCount: 6 }]),
  async (req, res) => {
    try {
      const { display_name, city_id, headline, bio, interests, languages, is_available, availability_schedule, existing_photos } = req.body;
      const { rows: currentRows } = await query('SELECT * FROM companion_profiles WHERE user_id = $1', [req.user.id]);
      if (!currentRows.length) return res.status(404).json({ error: 'Partner profile not found' });
      const current = currentRows[0];

      let photos = current.photos || [];
      if (existing_photos !== undefined) {
        photos = typeof existing_photos === 'string' ? JSON.parse(existing_photos) : existing_photos;
      }
      if (req.files?.photos?.length) {
        for (const f of req.files.photos) {
          photos.push(await resolveStoredFileUrl(f, 'profiles'));
        }
      }

      const parsedInterests = interests !== undefined ? (typeof interests === 'string' ? JSON.parse(interests) : interests) : current.interests;
      const parsedLangs = languages !== undefined ? (typeof languages === 'string' ? JSON.parse(languages) : languages) : current.languages;
      const parsedSchedule =
        availability_schedule !== undefined
          ? typeof availability_schedule === 'string'
            ? JSON.parse(availability_schedule)
            : availability_schedule
          : current.availability_schedule;

      const { rows } = await query(
        `UPDATE companion_profiles
         SET display_name = COALESCE($1, display_name),
             city_id = COALESCE($2, city_id),
             headline = COALESCE($3, headline),
             bio = COALESCE($4, bio),
             interests = $5::jsonb,
             languages = $6::jsonb,
             photos = $7::jsonb,
             is_available = COALESCE($8, is_available),
             availability_schedule = $9::jsonb,
             updated_at = NOW()
         WHERE user_id = $10
         RETURNING *`,
        [
          display_name?.trim() || null,
          city_id ? Number(city_id) : null,
          headline?.trim() || null,
          bio ?? null,
          JSON.stringify(parsedInterests),
          JSON.stringify(parsedLangs),
          JSON.stringify(photos),
          is_available !== undefined ? is_available === 'true' || is_available === true : null,
          JSON.stringify(parsedSchedule),
          req.user.id,
        ]
      );

      res.json({ profile: rows[0] });
    } catch (err) {
      console.error('Partner update error:', err);
      res.status(500).json({ error: 'Failed to update companion profile' });
    }
  }
);

router.put('/me/activities', authenticate, requireRole('companion', 'admin'), async (req, res) => {
  try {
    const { activities } = req.body;
    if (!Array.isArray(activities)) {
      return res.status(400).json({ error: 'Activities array is required' });
    }
    const { rows: compRows } = await query('SELECT id FROM companion_profiles WHERE user_id = $1', [req.user.id]);
    if (!compRows.length) return res.status(404).json({ error: 'Partner profile not found' });
    const companionId = compRows[0].id;

    await withTransaction(async (client) => {
      await client.query('DELETE FROM companion_activities WHERE companion_id = $1', [companionId]);
      let minPrice = Infinity;
      for (const item of activities) {
        if (!item.activity_id || item.is_enabled === false) continue;
        const price = Math.max(0, Number(item.price_inr || 0));
        if (price < minPrice) minPrice = price;
        await client.query(
          `INSERT INTO companion_activities (companion_id, activity_id, price_inr, duration_label, notes, is_enabled)
           VALUES ($1, $2, $3, $4, $5, TRUE)`,
          [companionId, Number(item.activity_id), price, item.duration_label || '2 Hours', item.notes || null]
        );
      }
      if (minPrice < Infinity) {
        await client.query('UPDATE companion_profiles SET starting_price = $1, updated_at = NOW() WHERE id = $2', [
          minPrice,
          companionId,
        ]);
      }
    });

    const { rows: updated } = await query(
      `SELECT ca.*, a.name, a.slug, a.icon
       FROM companion_activities ca JOIN activities a ON a.id = ca.activity_id
       WHERE ca.companion_id = $1`,
      [companionId]
    );
    res.json({ activities: updated });
  } catch (err) {
    console.error('Update partner activities error:', err);
    res.status(500).json({ error: 'Failed to update activities and prices' });
  }
});

// Become a Partner Registration / Application
router.post(
  '/apply',
  optionalAuth,
  uploadMiddleware.fields([
    { name: 'photos', maxCount: 6 },
    { name: 'govId', maxCount: 1 },
    { name: 'selfie', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const {
        fullName,
        dob,
        gender,
        cityId,
        phone,
        email,
        password,
        headline,
        bio,
        interests,
        languages,
        activities,
        availabilitySchedule,
      } = req.body;

      if (!fullName || !dob || !gender || !cityId || !bio) {
        return res.status(400).json({ error: 'Full name, date of birth, gender, city, and description are required' });
      }
      const age = computeAge(dob);
      if (age === null || age < 18) {
        return res.status(400).json({ error: 'Strict 18+ requirement: You must be at least 18 years old to register as a companion.' });
      }
      if (!['female', 'male', 'non-binary'].includes(gender)) {
        return res.status(400).json({ error: 'Invalid gender selection' });
      }

      const photoFiles = req.files?.photos || [];
      const govIdFile = req.files?.govId?.[0];
      const selfieFile = req.files?.selfie?.[0];

      if (!govIdFile || !selfieFile) {
        return res.status(400).json({ error: 'Both Government ID and live verification selfie are required' });
      }

      const photoUrls = [];
      for (const f of photoFiles) {
        photoUrls.push(await resolveStoredFileUrl(f, 'profiles'));
      }
      const govIdUrl = await resolveStoredFileUrl(govIdFile, 'verification');
      const selfieUrl = await resolveStoredFileUrl(selfieFile, 'verification');

      if (!photoUrls.length) {
        photoUrls.push(selfieUrl);
      }

      const parsedInterests = typeof interests === 'string' ? JSON.parse(interests) : interests || [];
      const parsedLangs = typeof languages === 'string' ? JSON.parse(languages) : languages || ['English', 'Hindi'];
      const parsedActivities = typeof activities === 'string' ? JSON.parse(activities) : activities || [];
      const parsedSchedule =
        typeof availabilitySchedule === 'string' ? JSON.parse(availabilitySchedule) : availabilitySchedule || {};

      const result = await withTransaction(async (client) => {
        let userId = req.user?.id;
        let userRow = null;

        if (!userId) {
          if (!email || !phone || !password) {
            throw Object.assign(new Error('Email, phone number, and password are required for new accounts'), { status: 400 });
          }
          const cleanEmail = String(email).trim().toLowerCase();
          const existing = await client.query('SELECT id FROM users WHERE email = $1 OR phone = $2', [
            cleanEmail,
            phone.trim(),
          ]);
          if (existing.rows.length) {
            throw Object.assign(new Error('An account with this email or phone already exists. Please log in first.'), { status: 409 });
          }
          const hash = await bcrypt.hash(password, 10);
          const uRes = await client.query(
            `INSERT INTO users (name, email, phone, password_hash, role, avatar_url, bio)
             VALUES ($1, $2, $3, $4, 'companion', $5, $6)
             RETURNING *`,
            [fullName.trim(), cleanEmail, phone.trim(), hash, photoUrls[0], bio]
          );
          userRow = uRes.rows[0];
          userId = userRow.id;
        } else {
          const existingComp = await client.query('SELECT id FROM companion_profiles WHERE user_id = $1', [userId]);
          if (existingComp.rows.length) {
            throw Object.assign(new Error('You already have a companion application/profile.'), { status: 409 });
          }
          const uRes = await client.query(
            `UPDATE users SET role = CASE WHEN role = 'admin' THEN 'admin' ELSE 'companion' END,
             avatar_url = COALESCE(avatar_url, $1), updated_at = NOW()
             WHERE id = $2 RETURNING *`,
            [photoUrls[0], userId]
          );
          userRow = uRes.rows[0];
        }

        const prices = parsedActivities.map((a) => Number(a.price_inr || 0)).filter((p) => p > 0);
        const startingPrice = prices.length ? Math.min(...prices) : 499;

        const compRes = await client.query(
          `INSERT INTO companion_profiles
            (user_id, display_name, dob, age, gender, city_id, headline, bio, interests, languages, photos,
             gov_id_url, selfie_url, approval_status, is_verified, is_demo, availability_schedule, starting_price)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11::jsonb, $12, $13, 'approved', FALSE, FALSE, $14::jsonb, $15)
           RETURNING *`,
          [
            userId,
            fullName.trim(),
            dob,
            age,
            gender,
            Number(cityId),
            headline?.trim() || `${fullName.trim()} — Social Companion`,
            bio.trim(),
            JSON.stringify(parsedInterests),
            JSON.stringify(parsedLangs),
            JSON.stringify(photoUrls),
            govIdUrl,
            selfieUrl,
            JSON.stringify(parsedSchedule),
            startingPrice,
          ]
        );
        const profile = compRes.rows[0];

        for (const act of parsedActivities) {
          if (!act.activity_id) continue;
          await client.query(
            `INSERT INTO companion_activities (companion_id, activity_id, price_inr, duration_label, is_enabled)
             VALUES ($1, $2, $3, $4, TRUE)
             ON CONFLICT (companion_id, activity_id) DO UPDATE SET price_inr = EXCLUDED.price_inr`,
            [profile.id, Number(act.activity_id), Math.max(0, Number(act.price_inr || 499)), act.duration_label || '2 Hours']
          );
        }

        return { userRow, profile };
      });

      // Notify admins for ID badge review
      const admins = await query(`SELECT id FROM users WHERE role = 'admin'`);
      for (const adm of admins.rows) {
        await createNotification({
          userId: adm.id,
          type: 'partner_application',
          title: 'New Real Partner Live — ID Review Needed',
          body: `${fullName.trim()} created a live companion profile. Review their Gov ID & selfie to grant the ID Verified badge.`,
          link: '/admin',
        });
      }

      const { password_hash, ...safeUser } = result.userRow;

      res.status(201).json({
        user: safeUser,
        profile: result.profile,
        message: 'Your partner profile is now live! Other users can discover and book you immediately while admin completes your ID Verified badge check.',
      });
    } catch (err) {
      console.error('Partner apply error:', err);
      res.status(err.status || 500).json({ error: err.message || 'Failed to submit partner application' });
    }
  }
);

// Individual Companion Profile Detail
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid companion ID' });

    const { rows } = await query(
      `SELECT cp.id, cp.user_id, cp.display_name, cp.age, cp.gender, cp.headline, cp.bio,
              cp.interests, cp.languages, cp.photos, cp.approval_status, cp.is_verified, cp.is_demo,
              cp.is_available, cp.availability_schedule, cp.starting_price, cp.rating_avg,
              cp.review_count, cp.popularity_score, cp.created_at,
              c.id AS city_id, c.name AS city_name, c.slug AS city_slug, c.popular_spots
       FROM companion_profiles cp
       JOIN users u ON u.id = cp.user_id
       LEFT JOIN cities c ON c.id = cp.city_id
       WHERE cp.id = $1 AND u.is_suspended = FALSE`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Companion not found' });

    const companion = rows[0];
    if (
      companion.approval_status !== 'approved' &&
      req.user?.id !== companion.user_id &&
      req.user?.role !== 'admin'
    ) {
      return res.status(404).json({ error: 'Companion profile is pending verification and not published yet' });
    }

    const [actsRes, reviewsRes, slotsRes, favRes] = await Promise.all([
      query(
        `SELECT ca.*, a.name, a.slug, a.icon, a.description
         FROM companion_activities ca
         JOIN activities a ON a.id = ca.activity_id
         WHERE ca.companion_id = $1 AND ca.is_enabled = TRUE
         ORDER BY ca.price_inr ASC`,
        [id]
      ),
      query(
        `SELECT r.*, u.name AS customer_name, u.avatar_url AS customer_avatar
         FROM reviews r
         JOIN users u ON u.id = r.customer_id
         WHERE r.companion_id = $1
         ORDER BY r.created_at DESC LIMIT 20`,
        [id]
      ),
      query(
        `SELECT booking_date::text AS booking_date, start_time
         FROM bookings
         WHERE companion_id = $1 AND status IN ('pending', 'accepted') AND booking_date >= CURRENT_DATE`,
        [id]
      ),
      req.user
        ? query('SELECT 1 FROM favourites WHERE user_id = $1 AND companion_id = $2', [req.user.id, id])
        : Promise.resolve({ rows: [] }),
    ]);

    res.json({
      companion: {
        ...companion,
        is_favourited: favRes.rows.length > 0,
      },
      activities: actsRes.rows,
      reviews: reviewsRes.rows,
      bookedSlots: slotsRes.rows,
    });
  } catch (err) {
    console.error('Get companion error:', err);
    res.status(500).json({ error: 'Failed to load companion profile' });
  }
});

export default router;
