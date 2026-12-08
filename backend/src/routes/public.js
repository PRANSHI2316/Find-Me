import express from 'express';
import { query } from '../config/db.js';

const router = express.Router();

router.get('/home', async (_req, res) => {
  try {
    const [citiesRes, activitiesRes, featuredRes, faqsRes, plansRes, settingsRes] = await Promise.all([
      query(
        `SELECT c.*,
          (SELECT COUNT(*)::int
           FROM companion_profiles cp
           JOIN users u ON u.id = cp.user_id
           WHERE cp.city_id = c.id AND cp.approval_status = 'approved' AND u.is_suspended = FALSE) AS companion_count
         FROM cities c
         WHERE c.is_active = TRUE
         ORDER BY c.sort_order ASC, c.name ASC`
      ),
      query('SELECT * FROM activities WHERE is_active = TRUE ORDER BY sort_order ASC, name ASC'),
      query(
        `SELECT cp.id, cp.display_name, cp.age, cp.gender, cp.headline, cp.interests, cp.languages,
                cp.photos, cp.is_verified, cp.is_demo, cp.is_available, cp.starting_price,
                cp.rating_avg, cp.review_count, cp.popularity_score,
                c.name AS city_name, c.slug AS city_slug
         FROM companion_profiles cp
         JOIN users u ON u.id = cp.user_id
         LEFT JOIN cities c ON c.id = cp.city_id
         WHERE cp.approval_status = 'approved' AND u.is_suspended = FALSE
         ORDER BY cp.is_demo ASC, cp.is_verified DESC, cp.popularity_score DESC, cp.created_at DESC
         LIMIT 8`
      ),
      query('SELECT * FROM faqs WHERE is_active = TRUE ORDER BY sort_order ASC, id ASC'),
      query('SELECT * FROM membership_plans WHERE is_active = TRUE ORDER BY price_inr ASC'),
      query('SELECT key, value FROM platform_settings'),
    ]);

    const settings = Object.fromEntries(settingsRes.rows.map((r) => [r.key, r.value]));

    res.json({
      cities: citiesRes.rows,
      activities: activitiesRes.rows,
      featuredCompanions: featuredRes.rows,
      faqs: faqsRes.rows,
      membershipPlans: plansRes.rows,
      settings,
    });
  } catch (err) {
    console.error('Home fetch error:', err);
    res.status(500).json({ error: 'Failed to load homepage data' });
  }
});

router.get('/cities', async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT c.*,
        (SELECT COUNT(*)::int
         FROM companion_profiles cp
         JOIN users u ON u.id = cp.user_id
         WHERE cp.city_id = c.id AND cp.approval_status = 'approved' AND u.is_suspended = FALSE) AS companion_count
       FROM cities c WHERE c.is_active = TRUE ORDER BY c.sort_order ASC, c.name ASC`
    );
    res.json({ cities: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load cities' });
  }
});

router.get('/cities/:slug', async (req, res) => {
  try {
    const { rows } = await query('SELECT * FROM cities WHERE slug = $1 AND is_active = TRUE', [req.params.slug]);
    if (!rows.length) return res.status(404).json({ error: 'City not found' });
    res.json({ city: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load city details' });
  }
});

router.get('/activities', async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM activities WHERE is_active = TRUE ORDER BY sort_order ASC');
    res.json({ activities: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load activities' });
  }
});

router.get('/faqs', async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM faqs WHERE is_active = TRUE ORDER BY sort_order ASC');
    res.json({ faqs: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load FAQs' });
  }
});

router.post('/contact', async (req, res) => {
  try {
    const { name, email, subject, message } = req.body;
    if (!name || !email || !subject || !message) {
      return res.status(400).json({ error: 'All contact fields are required' });
    }
    const { rows } = await query(
      `INSERT INTO contact_messages (name, email, subject, message)
       VALUES ($1, $2, $3, $4) RETURNING id, created_at`,
      [name.trim(), email.trim(), subject.trim(), message.trim()]
    );
    res.status(201).json({ message: 'Thank you! Our support team will get back to you shortly.', ticket: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to send message' });
  }
});

export default router;
