import { query } from '../config/db.js';

export const DEFAULT_SUBSCRIPTION_PLANS = [
  {
    name: 'Daily Pass',
    slug: 'daily-plan',
    price_inr: 99,
    duration_days: 1,
    description: 'Full 24-hour social pass to connect, send requests, and message companions.',
    features: [
      '24-hour full platform access',
      'Send connection & booking requests',
      'Real-time chat after acceptance',
      'Priority safety support',
    ],
  },
  {
    name: 'Weekly Pass',
    slug: 'weekly-plan',
    price_inr: 249,
    duration_days: 7,
    description: 'Ideal for weekend plans, movie nights, and visiting a city for a week.',
    features: [
      '7 days unlimited access',
      'Unlimited connection & booking requests',
      'Real-time chat after acceptance',
      'Save favourites & alerts',
    ],
  },
  {
    name: 'Monthly Plan',
    slug: 'monthly-plan',
    price_inr: 449,
    duration_days: 30,
    description: 'Most popular monthly pass for regular coffee meetups, events, and weekend hangouts.',
    features: [
      '30 days full access',
      'Priority request visibility',
      'Unlimited confirmed chat',
      '24/7 Trust & Safety support',
    ],
  },
  {
    name: '6-Month Plan',
    slug: 'six-months-plan',
    price_inr: 1199,
    duration_days: 180,
    description: 'Great value 6-month pass for ongoing events, collaborations, and city activities.',
    features: [
      '180 days full access',
      'Lowest per-month rate',
      'Priority partner responses',
      'Easy plan upgrade anytime',
    ],
  },
  {
    name: 'Yearly Plan',
    slug: 'yearly-plan',
    price_inr: 2499,
    duration_days: 365,
    description: 'Complete 1-year VIP membership with maximum savings and priority platform benefits.',
    features: [
      '365 days full access',
      'VIP Verified Member badge',
      'Priority customer support',
      'All future city expansions included',
    ],
  },
];

export async function listActiveSubscriptionPlans() {
  const { rows } = await query(
    'SELECT * FROM membership_plans WHERE is_active = TRUE ORDER BY price_inr ASC'
  );
  return rows;
}

export async function getSubscriptionPlanById(planId) {
  const { rows } = await query(
    'SELECT * FROM membership_plans WHERE id = $1 AND is_active = TRUE LIMIT 1',
    [Number(planId)]
  );
  return rows[0] || null;
}

export async function expireStaleSubscriptions(userId, dbClient = null) {
  const run = dbClient ? dbClient.query.bind(dbClient) : query;
  await run(
    `UPDATE user_memberships
     SET status = 'expired'
     WHERE user_id = $1 AND status = 'active' AND expires_at <= NOW()`,
    [userId]
  );
}

export async function getActiveSubscription(userId) {
  await expireStaleSubscriptions(userId);
  const { rows } = await query(
    `SELECT um.*, mp.name AS plan_name, mp.slug AS plan_slug, mp.price_inr, mp.duration_days,
            GREATEST(0, CEIL(EXTRACT(EPOCH FROM (um.expires_at - NOW())) / 86400))::int AS remaining_days
     FROM user_memberships um
     JOIN membership_plans mp ON mp.id = um.plan_id
     WHERE um.user_id = $1 AND um.status = 'active' AND um.expires_at > NOW()
     ORDER BY um.expires_at DESC
     LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
}

export async function getSubscriptionHistory(userId) {
  const { rows } = await query(
    `SELECT um.*, mp.name AS plan_name, mp.slug AS plan_slug, mp.price_inr, mp.duration_days
     FROM user_memberships um
     JOIN membership_plans mp ON mp.id = um.plan_id
     WHERE um.user_id = $1
     ORDER BY um.starts_at DESC`,
    [userId]
  );
  return rows;
}

export async function activateSubscriptionTx(client, { userId, planId, paymentId }) {
  const planRes = await client.query(
    'SELECT id, name, slug, price_inr, duration_days FROM membership_plans WHERE id = $1 AND is_active = TRUE',
    [Number(planId)]
  );
  if (!planRes.rows.length) {
    throw Object.assign(new Error('Subscription plan not found'), { status: 404 });
  }
  const plan = planRes.rows[0];
  const days = Number(plan.duration_days || 30);

  await expireStaleSubscriptions(userId, client);

  const activeRes = await client.query(
    `SELECT * FROM user_memberships
     WHERE user_id = $1 AND status = 'active' AND expires_at > NOW()
     ORDER BY expires_at DESC LIMIT 1
     FOR UPDATE`,
    [userId]
  );

  let startsAt = new Date();
  if (activeRes.rows.length) {
    const current = activeRes.rows[0];
    if (current.plan_id === plan.id) {
      // Renewal extends validity from current expiry timestamp
      startsAt = new Date(current.expires_at);
    }
    // Supersede old active row so only one active row represents the latest validity window
    await client.query(`UPDATE user_memberships SET status = 'cancelled' WHERE id = $1`, [current.id]);
  }

  const expiresAt = new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1000);
  const { rows: inserted } = await client.query(
    `INSERT INTO user_memberships (user_id, plan_id, status, starts_at, expires_at, payment_id)
     VALUES ($1, $2, 'active', NOW(), $3, $4)
     RETURNING *`,
    [userId, plan.id, expiresAt, paymentId]
  );

  return {
    subscription: inserted[0],
    planName: plan.name,
    planSlug: plan.slug,
    durationDays: days,
    expiresAt,
  };
}
