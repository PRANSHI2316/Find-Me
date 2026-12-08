import express from 'express';
import { query } from '../config/db.js';
import { authenticate, getActiveMembership, requireActiveSubscription } from '../middleware/auth.js';
import { createNotification, getSocketIo } from '../utils/notify.js';

const router = express.Router();

async function ensureCustomerCanMessage(booking, user) {
  if (booking.customer_id !== user.id || user.role === 'admin') return true;
  const sub = await getActiveMembership(user.id);
  return Boolean(sub);
}

// Favourites
router.get('/favourites', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT cp.id, cp.display_name, cp.age, cp.gender, cp.headline, cp.photos, cp.starting_price,
              cp.is_verified, cp.is_demo, c.name AS city_name, c.slug AS city_slug
       FROM favourites f
       JOIN companion_profiles cp ON cp.id = f.companion_id
       LEFT JOIN cities c ON c.id = cp.city_id
       WHERE f.user_id = $1
       ORDER BY f.created_at DESC`,
      [req.user.id]
    );
    res.json({ favourites: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load favourites' });
  }
});

router.post('/favourites/:companionId', authenticate, async (req, res) => {
  try {
    const companionId = Number(req.params.companionId);
    const existing = await query('SELECT id FROM favourites WHERE user_id = $1 AND companion_id = $2', [
      req.user.id,
      companionId,
    ]);
    if (existing.rows.length) {
      await query('DELETE FROM favourites WHERE user_id = $1 AND companion_id = $2', [req.user.id, companionId]);
      return res.json({ favourited: false });
    }
    await query('INSERT INTO favourites (user_id, companion_id) VALUES ($1, $2)', [req.user.id, companionId]);
    res.json({ favourited: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to toggle favourite' });
  }
});

// Notifications
router.get('/notifications', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 40',
      [req.user.id]
    );
    const unreadCount = rows.filter((n) => !n.is_read).length;
    res.json({ notifications: rows, unreadCount });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load notifications' });
  }
});

router.patch('/notifications/read-all', authenticate, async (req, res) => {
  try {
    await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [req.user.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update notifications' });
  }
});

router.patch('/notifications/:id/read', authenticate, async (req, res) => {
  try {
    await query('UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2', [
      Number(req.params.id),
      req.user.id,
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update notification' });
  }
});

// Chat Threads (enforces active subscription for customer accounts)
router.get('/messages/threads', authenticate, requireActiveSubscription, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT b.id AS booking_id, b.booking_code, b.activity_name, b.booking_date, b.start_time,
              b.public_venue, b.status AS booking_status, b.customer_id,
              cp.id AS companion_id, cp.user_id AS companion_user_id, cp.display_name AS companion_name, cp.photos AS companion_photos,
              cu.name AS customer_name, cu.avatar_url AS customer_avatar,
              (SELECT content FROM messages m WHERE m.booking_id = b.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
              (SELECT created_at FROM messages m WHERE m.booking_id = b.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_at,
              (SELECT COUNT(*)::int FROM messages m WHERE m.booking_id = b.id AND m.receiver_id = $1 AND m.is_read = FALSE) AS unread_count
       FROM bookings b
       JOIN companion_profiles cp ON cp.id = b.companion_id
       JOIN users cu ON cu.id = b.customer_id
       WHERE b.status IN ('accepted', 'completed')
         AND (b.customer_id = $1 OR cp.user_id = $1)
       ORDER BY COALESCE(
         (SELECT created_at FROM messages m WHERE m.booking_id = b.id ORDER BY m.created_at DESC LIMIT 1),
         b.updated_at
       ) DESC`,
      [req.user.id]
    );
    res.json({ threads: rows });
  } catch (err) {
    console.error('Load threads error:', err);
    res.status(500).json({ error: 'Failed to load chat threads' });
  }
});

router.get('/messages/:bookingId', authenticate, async (req, res) => {
  try {
    const bookingId = Number(req.params.bookingId);
    const { rows: bRows } = await query(
      `SELECT b.*, cp.user_id AS companion_user_id, cp.display_name AS companion_name, cp.photos AS companion_photos,
              cu.name AS customer_name, cu.avatar_url AS customer_avatar
       FROM bookings b
       JOIN companion_profiles cp ON cp.id = b.companion_id
       JOIN users cu ON cu.id = b.customer_id
       WHERE b.id = $1`,
      [bookingId]
    );
    if (!bRows.length) return res.status(404).json({ error: 'Booking not found' });
    const booking = bRows[0];

    if (booking.customer_id !== req.user.id && booking.companion_user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    if (!(await ensureCustomerCanMessage(booking, req.user))) {
      return res.status(403).json({
        error: 'Active subscription required to access messages.',
        code: 'SUBSCRIPTION_REQUIRED',
        redirectTo: '/plans',
      });
    }
    if (!['accepted', 'completed'].includes(booking.status)) {
      return res.status(403).json({ error: 'Chat is unlocked only after the companion accepts the booking.' });
    }

    await query(
      'UPDATE messages SET is_read = TRUE WHERE booking_id = $1 AND receiver_id = $2 AND is_read = FALSE',
      [bookingId, req.user.id]
    );

    const { rows: messages } = await query(
      `SELECT m.*, u.name AS sender_name, u.avatar_url AS sender_avatar
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.booking_id = $1
       ORDER BY m.created_at ASC`,
      [bookingId]
    );

    res.json({ booking, messages });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load conversation' });
  }
});

router.post('/messages/:bookingId', authenticate, async (req, res) => {
  try {
    const bookingId = Number(req.params.bookingId);
    const { content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Message content cannot be empty' });
    }

    const { rows: bRows } = await query(
      `SELECT b.*, cp.user_id AS companion_user_id
       FROM bookings b JOIN companion_profiles cp ON cp.id = b.companion_id
       WHERE b.id = $1`,
      [bookingId]
    );
    if (!bRows.length) return res.status(404).json({ error: 'Booking not found' });
    const booking = bRows[0];

    if (booking.customer_id !== req.user.id && booking.companion_user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    if (!(await ensureCustomerCanMessage(booking, req.user))) {
      return res.status(403).json({
        error: 'Active subscription required to access messages.',
        code: 'SUBSCRIPTION_REQUIRED',
        redirectTo: '/plans',
      });
    }
    if (!['accepted', 'completed'].includes(booking.status)) {
      return res.status(403).json({ error: 'Chat is only available after booking acceptance' });
    }

    const receiverId = booking.customer_id === req.user.id ? booking.companion_user_id : booking.customer_id;

    // Block check
    const blockCheck = await query(
      `SELECT 1 FROM reports_blocks
       WHERE action_type = 'block'
       AND ((reporter_id = $1 AND target_user_id = $2) OR (reporter_id = $2 AND target_user_id = $1))`,
      [req.user.id, receiverId]
    );
    if (blockCheck.rows.length) {
      return res.status(403).json({ error: 'Messaging disabled because one user has blocked the other' });
    }

    const { rows: inserted } = await query(
      `INSERT INTO messages (booking_id, sender_id, receiver_id, content)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [bookingId, req.user.id, receiverId, content.trim()]
    );
    const msg = { ...inserted[0], sender_name: req.user.name, sender_avatar: req.user.avatar_url };

    const io = getSocketIo();
    if (io) {
      io.to(`booking:${bookingId}`).emit('chat:message', msg);
      io.to(`user:${receiverId}`).emit('chat:unread', { bookingId });
    }

    await createNotification({
      userId: receiverId,
      type: 'new_message',
      title: `New message from ${req.user.name}`,
      body: content.trim().slice(0, 100),
      link: `/messages/${bookingId}`,
    });

    res.status(201).json({ message: msg });
  } catch (err) {
    console.error('Send message error:', err);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// Report or Block
router.post('/report-block', authenticate, async (req, res) => {
  try {
    const { targetUserId, companionId, bookingId, actionType, reason, details } = req.body;
    if (!['report', 'block'].includes(actionType) || !reason) {
      return res.status(400).json({ error: 'Valid actionType (report/block) and reason are required' });
    }

    let resolvedTargetUserId = targetUserId ? Number(targetUserId) : null;
    if (!resolvedTargetUserId && companionId) {
      const cRes = await query('SELECT user_id FROM companion_profiles WHERE id = $1', [Number(companionId)]);
      if (cRes.rows.length) resolvedTargetUserId = cRes.rows[0].user_id;
    }
    if (!resolvedTargetUserId) {
      return res.status(400).json({ error: 'Target user not found' });
    }
    if (resolvedTargetUserId === req.user.id) {
      return res.status(400).json({ error: 'You cannot report or block yourself' });
    }

    const { rows } = await query(
      `INSERT INTO reports_blocks (reporter_id, target_user_id, booking_id, action_type, reason, details)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [req.user.id, resolvedTargetUserId, bookingId ? Number(bookingId) : null, actionType, reason.trim(), details?.trim() || null]
    );

    res.status(201).json({
      record: rows[0],
      message: actionType === 'block' ? 'User blocked successfully.' : 'Report submitted to our Trust & Safety team.',
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit report/block' });
  }
});

router.get('/blocked', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT rb.*, u.name AS target_name
       FROM reports_blocks rb
       JOIN users u ON u.id = rb.target_user_id
       WHERE rb.reporter_id = $1 AND rb.action_type = 'block'
       ORDER BY rb.created_at DESC`,
      [req.user.id]
    );
    res.json({ blocked: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load blocked users' });
  }
});

export default router;
