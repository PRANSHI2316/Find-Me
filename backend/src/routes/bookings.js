import express from 'express';
import crypto from 'crypto';
import { query, withTransaction } from '../config/db.js';
import { authenticate, requireActiveSubscription } from '../middleware/auth.js';
import { createNotification } from '../utils/notify.js';
import {
  dispatchMeetupPinAlerts,
  ensureMeetupCheckinCodes,
  formatBookingForViewer,
  verifyMeetupCheckinPin,
} from '../services/meetupVerificationService.js';

const router = express.Router();

// Create Connection / Booking Request (enforces active subscription paywall)
router.post('/', authenticate, requireActiveSubscription, async (req, res) => {
  try {
    const { companionId, activityId, bookingDate, startTime, durationHours = 2, publicVenue, notes } = req.body;

    if (!companionId || !activityId || !bookingDate || !startTime || !publicVenue) {
      return res.status(400).json({ error: 'Companion, activity, date, time, and public meeting venue are required' });
    }

    const booking = await withTransaction(async (client) => {
      const compRes = await client.query(
        `SELECT cp.*, u.name AS companion_name
         FROM companion_profiles cp
         JOIN users u ON u.id = cp.user_id
         WHERE cp.id = $1 AND cp.approval_status = 'approved' AND u.is_suspended = FALSE`,
        [Number(companionId)]
      );
      if (!compRes.rows.length) {
        throw Object.assign(new Error('Companion is not available for booking'), { status: 404 });
      }
      const companion = compRes.rows[0];
      if (companion.user_id === req.user.id) {
        throw Object.assign(new Error('You cannot book your own companion profile'), { status: 400 });
      }
      if (!companion.is_available) {
        throw Object.assign(new Error('This companion is currently paused and not accepting new bookings'), { status: 400 });
      }

      // Block check
      const blockRes = await client.query(
        `SELECT 1 FROM reports_blocks
         WHERE action_type = 'block'
         AND ((reporter_id = $1 AND target_user_id = $2) OR (reporter_id = $2 AND target_user_id = $1))`,
        [req.user.id, companion.user_id]
      );
      if (blockRes.rows.length) {
        throw Object.assign(new Error('Booking unavailable due to user block settings'), { status: 403 });
      }

      // Activity & rate lookup
      const actRes = await client.query(
        `SELECT ca.price_inr, a.name AS activity_name
         FROM companion_activities ca
         JOIN activities a ON a.id = ca.activity_id
         WHERE ca.companion_id = $1 AND ca.activity_id = $2 AND ca.is_enabled = TRUE`,
        [companion.id, Number(activityId)]
      );
      if (!actRes.rows.length) {
        throw Object.assign(new Error('Selected activity is not offered by this companion'), { status: 400 });
      }

      // Lock overlapping slot check
      const conflictRes = await client.query(
        `SELECT id FROM bookings
         WHERE companion_id = $1 AND booking_date = $2 AND start_time = $3 AND status IN ('pending', 'accepted')
         FOR UPDATE`,
        [companion.id, bookingDate, startTime.trim()]
      );
      if (conflictRes.rows.length) {
        throw Object.assign(new Error('This time slot is already booked or pending. Please pick another slot.'), { status: 409 });
      }

      // Platform fee calculation from admin-configurable settings
      const settingRes = await client.query(`SELECT value FROM platform_settings WHERE key = 'pricing'`);
      const pricing = settingRes.rows[0]?.value || { platform_fee_percent: 10, platform_fee_fixed_inr: 29 };
      const activityPrice = actRes.rows[0].price_inr;
      const pctFee = Math.round((activityPrice * Number(pricing.platform_fee_percent || 0)) / 100);
      const fixedFee = Number(pricing.platform_fee_fixed_inr || 0);
      const platformFee = pctFee + fixedFee;
      const totalAmount = activityPrice + platformFee;
      const bookingCode = `PO-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const insertRes = await client.query(
        `INSERT INTO bookings
          (booking_code, customer_id, companion_id, activity_id, activity_name, booking_date, start_time,
           duration_hours, public_venue, notes, activity_price_inr, platform_fee_inr, total_amount_inr)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING *`,
        [
          bookingCode,
          req.user.id,
          companion.id,
          Number(activityId),
          actRes.rows[0].activity_name,
          bookingDate,
          startTime.trim(),
          Math.max(1, Number(durationHours)),
          publicVenue.trim(),
          notes?.trim() || null,
          activityPrice,
          platformFee,
          totalAmount,
        ]
      );

      return { booking: insertRes.rows[0], companionUserId: companion.user_id, companionName: companion.display_name };
    });

    await createNotification({
      userId: booking.companionUserId,
      type: 'booking_request',
      title: 'New Booking Request',
      body: `${req.user.name} requested ${booking.booking.activity_name} on ${booking.booking.booking_date.toISOString().slice(0, 10)} at ${booking.booking.start_time}.`,
      link: '/partner-dashboard',
    });

    res.status(201).json({
      booking: formatBookingForViewer(booking.booking, 'customer'),
      message: `Booking request sent to ${booking.companionName}. Chat unlocks once accepted.`,
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'This companion already has a booking for that date and time slot.' });
    }
    console.error('Create booking error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Failed to create booking' });
  }
});

// List My Bookings (Customer or Partner scope)
router.get('/my', authenticate, async (req, res) => {
  try {
    const scope = req.query.scope === 'partner' ? 'partner' : 'customer';
    let rows;
    if (scope === 'partner') {
      const compRes = await query('SELECT id FROM companion_profiles WHERE user_id = $1', [req.user.id]);
      if (!compRes.rows.length) return res.json({ bookings: [] });
      const resQ = await query(
        `SELECT b.*, u.name AS customer_name, u.avatar_url AS customer_avatar, u.city AS customer_city,
                (SELECT COUNT(*)::int FROM messages m WHERE m.booking_id = b.id AND m.receiver_id = $2 AND m.is_read = FALSE) AS unread_count
         FROM bookings b
         JOIN users u ON u.id = b.customer_id
         WHERE b.companion_id = $1
         ORDER BY b.created_at DESC`,
        [compRes.rows[0].id, req.user.id]
      );
      rows = resQ.rows;
    } else {
      const resQ = await query(
        `SELECT b.*, cp.display_name AS companion_name, cp.photos AS companion_photos, cp.user_id AS companion_user_id,
                c.name AS city_name,
                EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS has_review,
                (SELECT COUNT(*)::int FROM messages m WHERE m.booking_id = b.id AND m.receiver_id = $1 AND m.is_read = FALSE) AS unread_count
         FROM bookings b
         JOIN companion_profiles cp ON cp.id = b.companion_id
         LEFT JOIN cities c ON c.id = cp.city_id
         WHERE b.customer_id = $1
         ORDER BY b.created_at DESC`,
        [req.user.id]
      );
      rows = resQ.rows;
    }
    const formattedRows = await Promise.all(
      rows.map(async (b) => {
        let row = b;
        if (b.status === 'accepted' && b.payment_status === 'paid' && (!b.customer_checkin_otp || !b.companion_checkin_otp)) {
          const ensured = await ensureMeetupCheckinCodes(null, b.id);
          if (ensured.booking) row = { ...b, ...ensured.booking };
          if (ensured.generated && ensured.dispatchPayload) {
            dispatchMeetupPinAlerts(ensured.dispatchPayload).catch(() => {});
          }
        }
        return formatBookingForViewer(row, scope);
      })
    );
    res.json({ bookings: formattedRows });
  } catch (err) {
    console.error('List bookings error:', err);
    res.status(500).json({ error: 'Failed to load bookings' });
  }
});

// Update Booking Status
router.patch('/:id/status', authenticate, async (req, res) => {
  try {
    const bookingId = Number(req.params.id);
    const { status, reason } = req.body;
    if (!['accepted', 'rejected', 'cancelled', 'completed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid booking status' });
    }

    const { rows } = await query(
      `SELECT b.*, cp.user_id AS companion_user_id, cp.display_name AS companion_name, u.name AS customer_name
       FROM bookings b
       JOIN companion_profiles cp ON cp.id = b.companion_id
       JOIN users u ON u.id = b.customer_id
       WHERE b.id = $1`,
      [bookingId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Booking not found' });
    const booking = rows[0];

    const isCustomer = booking.customer_id === req.user.id;
    const isPartner = booking.companion_user_id === req.user.id;
    const isAdmin = req.user.role === 'admin';

    if (!isCustomer && !isPartner && !isAdmin) {
      return res.status(403).json({ error: 'Not authorized to update this booking' });
    }

    if ((status === 'accepted' || status === 'rejected' || status === 'completed') && !isPartner && !isAdmin) {
      return res.status(403).json({ error: 'Only the companion or admin can accept, reject, or complete a booking' });
    }

    if (status === 'cancelled') {
      if (!['pending', 'accepted'].includes(booking.status)) {
        return res.status(400).json({ error: 'Only pending or accepted bookings can be cancelled' });
      }
    } else if (status === 'accepted' || status === 'rejected') {
      if (booking.status !== 'pending') {
        return res.status(400).json({ error: 'Only pending requests can be accepted or rejected' });
      }
    } else if (status === 'completed') {
      if (booking.status !== 'accepted') {
        return res.status(400).json({ error: 'Only accepted bookings can be marked completed' });
      }
    }

    const { rows: updated } = await query(
      `UPDATE bookings
       SET status = $1::varchar,
           cancelled_by = CASE WHEN $1::varchar = 'cancelled' THEN $2::int ELSE cancelled_by END,
           cancellation_reason = COALESCE($3::text, cancellation_reason),
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [status, req.user.id, reason?.trim() || null, bookingId]
    );

    let bookingRow = updated[0];
    if (status === 'accepted') {
      const ensured = await ensureMeetupCheckinCodes(null, bookingId);
      if (ensured.booking) bookingRow = ensured.booking;
      if (ensured.generated && ensured.dispatchPayload) {
        await dispatchMeetupPinAlerts(ensured.dispatchPayload);
      }
    }

    const notifyTarget = isCustomer ? booking.companion_user_id : booking.customer_id;
    const statusLabel = status.charAt(0).toUpperCase() + status.slice(1);
    await createNotification({
      userId: notifyTarget,
      type: `booking_${status}`,
      title: `Booking ${statusLabel}`,
      body:
        status === 'accepted'
          ? `${booking.companion_name} accepted your ${booking.activity_name} booking! Complete payment to receive your 2-way Meetup Safety PINs and start chatting.`
          : `Booking ${booking.booking_code} (${booking.activity_name}) is now ${status}.`,
      link: status === 'accepted' ? `/messages/${booking.id}` : isCustomer ? '/partner-dashboard' : '/dashboard',
    });

    const viewerRole = isPartner ? 'partner' : isCustomer ? 'customer' : 'admin';
    res.json({ booking: formatBookingForViewer(bookingRow, viewerRole) });
  } catch (err) {
    console.error('Update booking status error:', err);
    res.status(500).json({ error: 'Failed to update booking status' });
  }
});

// Mutual Rapido-style In-Person Meetup Safety OTP Verification
router.post('/:id/verify-checkin', authenticate, async (req, res) => {
  try {
    const result = await verifyMeetupCheckinPin({
      bookingId: Number(req.params.id),
      actorUserId: req.user.id,
      code: req.body?.code,
    });
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to verify meetup safety code' });
  }
});

// Leave Review on Completed Booking
router.post('/:id/review', authenticate, async (req, res) => {
  try {
    const bookingId = Number(req.params.id);
    const { rating, comment } = req.body;
    const numRating = Number(rating);
    if (!numRating || numRating < 1 || numRating > 5) {
      return res.status(400).json({ error: 'Rating between 1 and 5 is required' });
    }

    const { rows } = await query('SELECT * FROM bookings WHERE id = $1 AND customer_id = $2', [bookingId, req.user.id]);
    if (!rows.length) return res.status(404).json({ error: 'Booking not found' });
    const booking = rows[0];
    if (booking.status !== 'completed') {
      return res.status(400).json({ error: 'You can only review completed bookings' });
    }

    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO reviews (booking_id, companion_id, customer_id, rating, comment, is_demo)
         VALUES ($1, $2, $3, $4, $5, FALSE)`,
        [bookingId, booking.companion_id, req.user.id, numRating, comment?.trim() || null]
      );
      await client.query(
        `UPDATE companion_profiles
         SET rating_avg = (SELECT COALESCE(AVG(rating), 0)::numeric(3,2) FROM reviews WHERE companion_id = $1),
             review_count = (SELECT COUNT(*)::int FROM reviews WHERE companion_id = $1)
         WHERE id = $1`,
        [booking.companion_id]
      );
    });

    res.status(201).json({ message: 'Thank you for your review!' });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'You have already reviewed this booking' });
    }
    res.status(500).json({ error: 'Failed to submit review' });
  }
});

export default router;
