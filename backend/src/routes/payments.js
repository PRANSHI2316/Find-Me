import express from 'express';
import { query, withTransaction } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { createNotification } from '../utils/notify.js';
import {
  activateSubscriptionTx,
  getActiveSubscription,
  getSubscriptionHistory,
  getSubscriptionPlanById,
  listActiveSubscriptionPlans,
} from '../services/subscriptionService.js';
import {
  createGatewayOrder,
  getPaymentGatewayConfig,
  isRazorpayConfigured,
  verifyGatewayPayment,
  verifyRazorpayWebhookSignature,
} from '../services/paymentGateway.js';
import { dispatchMeetupPinAlerts, ensureMeetupCheckinCodes } from '../services/meetupVerificationService.js';

const router = express.Router();

async function recordVerifiedSubscriptionPayment(client, { userId, plan, gatewayOrder, verifiedPayment }) {
  const { rows: paymentRows } = await client.query(
    `INSERT INTO payments
      (user_id, membership_plan_id, payment_type, razorpay_order_id, razorpay_payment_id,
       razorpay_signature, payment_method, amount_inr, status, gateway_payload)
     VALUES ($1, $2, 'membership', $3, $4, $5, $6, $7, 'verified', $8::jsonb)
     RETURNING *`,
    [
      userId,
      plan.id,
      gatewayOrder.id,
      verifiedPayment.paymentId,
      verifiedPayment.signature,
      verifiedPayment.paymentMethod,
      plan.price_inr,
      JSON.stringify({ order: gatewayOrder, provider: verifiedPayment.provider }),
    ]
  );

  const activation = await activateSubscriptionTx(client, {
    userId,
    planId: plan.id,
    paymentId: paymentRows[0].id,
  });

  return { payment: paymentRows[0], activation };
}

router.get('/config', (_req, res) => {
  res.json(getPaymentGatewayConfig());
});

router.get('/plans', async (_req, res) => {
  try {
    const plans = await listActiveSubscriptionPlans();
    res.json({ plans });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load subscription plans' });
  }
});

router.get('/subscription', authenticate, async (req, res) => {
  try {
    const [activeSubscription, history] = await Promise.all([
      getActiveSubscription(req.user.id),
      getSubscriptionHistory(req.user.id),
    ]);
    res.json({ activeSubscription, history });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load subscription status' });
  }
});

// Modular "Subscribe Now" endpoint: activates immediately in mock mode, or returns Razorpay order when configured
router.post('/subscribe', authenticate, async (req, res) => {
  try {
    const { planId, membershipPlanId, paymentMethod = 'upi' } = req.body || {};
    const targetPlanId = Number(planId || membershipPlanId);
    if (!targetPlanId) {
      return res.status(400).json({ error: 'A valid subscription plan ID is required' });
    }

    const plan = await getSubscriptionPlanById(targetPlanId);
    if (!plan) {
      return res.status(404).json({ error: 'Subscription plan not found' });
    }

    const receipt = `sub_${plan.slug}_${req.user.id}_${Date.now()}`;
    const gatewayOrder = await createGatewayOrder({
      amountInr: plan.price_inr,
      receipt,
      notes: {
        userId: String(req.user.id),
        paymentType: 'membership',
        membershipPlanId: String(plan.id),
      },
    });

    if (gatewayOrder.provider === 'razorpay') {
      const { rows: pendingRows } = await query(
        `INSERT INTO payments (user_id, membership_plan_id, payment_type, razorpay_order_id, amount_inr, status, gateway_payload)
         VALUES ($1, $2, 'membership', $3, $4, 'created', $5::jsonb)
         RETURNING *`,
        [req.user.id, plan.id, gatewayOrder.order.id, plan.price_inr, JSON.stringify(gatewayOrder.order)]
      );
      return res.json({
        mode: 'razorpay',
        requiresCheckout: true,
        keyId: gatewayOrder.keyId,
        order: gatewayOrder.order,
        payment: pendingRows[0],
        plan,
      });
    }

    // Mock / simulated placeholder payment flow
    const verifiedPayment = await verifyGatewayPayment({
      orderId: gatewayOrder.order.id,
      paymentMethod: `mock_${String(paymentMethod || 'upi').toLowerCase()}`,
    });

    const result = await withTransaction((client) =>
      recordVerifiedSubscriptionPayment(client, {
        userId: req.user.id,
        plan,
        gatewayOrder: gatewayOrder.order,
        verifiedPayment,
      })
    );

    await createNotification({
      userId: req.user.id,
      type: 'payment_verified',
      title: 'Subscription Activated',
      body: `${result.activation.planName} activated for ${result.activation.durationDays} day(s) until ${new Date(
        result.activation.expiresAt
      ).toLocaleDateString()}.`,
      link: '/plans',
    });

    res.status(201).json({
      mode: 'mock',
      requiresCheckout: false,
      activated: true,
      payment: result.payment,
      activation: result.activation,
      subscription: result.activation.subscription,
      message: `${result.activation.planName} activated successfully!`,
    });
  } catch (err) {
    console.error('Subscribe error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Failed to process subscription' });
  }
});

router.post('/create-order', authenticate, async (req, res) => {
  try {
    const { paymentType, bookingId, membershipPlanId } = req.body;
    if (!['booking', 'membership'].includes(paymentType)) {
      return res.status(400).json({ error: 'Invalid payment type' });
    }

    let amountInr = 0;
    let receipt = '';

    if (paymentType === 'booking') {
      const { rows } = await query('SELECT * FROM bookings WHERE id = $1 AND customer_id = $2', [
        Number(bookingId),
        req.user.id,
      ]);
      if (!rows.length) return res.status(404).json({ error: 'Booking not found' });
      const b = rows[0];
      if (b.payment_status === 'paid') {
        return res.status(400).json({ error: 'This booking is already paid' });
      }
      amountInr = b.total_amount_inr;
      receipt = `bk_${b.booking_code}_${Date.now()}`;
    } else {
      const plan = await getSubscriptionPlanById(membershipPlanId);
      if (!plan) return res.status(404).json({ error: 'Subscription plan not found' });
      amountInr = plan.price_inr;
      receipt = `sub_${plan.slug}_${req.user.id}_${Date.now()}`;
    }

    const gatewayOrder = await createGatewayOrder({
      amountInr,
      receipt,
      notes: {
        userId: String(req.user.id),
        paymentType,
        bookingId: bookingId ? String(bookingId) : '',
        membershipPlanId: membershipPlanId ? String(membershipPlanId) : '',
      },
    });

    const { rows: paymentRows } = await query(
      `INSERT INTO payments (user_id, booking_id, membership_plan_id, payment_type, razorpay_order_id, amount_inr, status, gateway_payload)
       VALUES ($1, $2, $3, $4, $5, $6, 'created', $7::jsonb)
       RETURNING *`,
      [
        req.user.id,
        bookingId ? Number(bookingId) : null,
        membershipPlanId ? Number(membershipPlanId) : null,
        paymentType,
        gatewayOrder.order.id,
        amountInr,
        JSON.stringify(gatewayOrder.order),
      ]
    );

    res.json({
      provider: gatewayOrder.provider,
      keyId: gatewayOrder.keyId,
      order: gatewayOrder.order,
      payment: paymentRows[0],
    });
  } catch (err) {
    console.error('Create payment order error:', err);
    res.status(500).json({ error: 'Failed to create payment order' });
  }
});

router.post('/verify', authenticate, async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, paymentMethod } = req.body || {};
    if (!razorpay_order_id) {
      return res.status(400).json({ error: 'Missing payment order ID' });
    }

    const verification = await verifyGatewayPayment({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
      paymentMethod,
    });

    if (!verification.verified) {
      await query(
        `UPDATE payments SET status = 'failed' WHERE razorpay_order_id = $1 AND user_id = $2`,
        [razorpay_order_id, req.user.id]
      );
      return res.status(400).json({ error: verification.error || 'Payment verification failed' });
    }

    const result = await withTransaction(async (client) => {
      const dupPay = await client.query(
        'SELECT id FROM payments WHERE razorpay_payment_id = $1 AND status = $2',
        [verification.paymentId, 'verified']
      );
      if (dupPay.rows.length) {
        throw Object.assign(new Error('Duplicate payment transaction already verified'), { status: 409 });
      }

      const existingOrder = await client.query(
        'SELECT * FROM payments WHERE razorpay_order_id = $1 AND user_id = $2 FOR UPDATE',
        [razorpay_order_id, req.user.id]
      );
      if (!existingOrder.rows.length) {
        throw Object.assign(new Error('Matching payment order not found'), { status: 404 });
      }
      if (existingOrder.rows[0].status === 'verified') {
        throw Object.assign(new Error('This order has already been verified'), { status: 409 });
      }

      const { rows } = await client.query(
        `UPDATE payments
         SET razorpay_payment_id = $1,
             razorpay_signature = $2,
             payment_method = COALESCE($3, payment_method),
             status = 'verified'
         WHERE id = $4
         RETURNING *`,
        [verification.paymentId, verification.signature, verification.paymentMethod, existingOrder.rows[0].id]
      );
      const p = rows[0];

      let activation = null;
      let meetupCheckinDispatch = null;
      if (p.payment_type === 'booking' && p.booking_id) {
        await client.query(`UPDATE bookings SET payment_status = 'paid', updated_at = NOW() WHERE id = $1`, [
          p.booking_id,
        ]);
        const pinRes = await ensureMeetupCheckinCodes(client, p.booking_id);
        if (pinRes.generated) meetupCheckinDispatch = pinRes.dispatchPayload;
      } else if (p.payment_type === 'membership' && p.membership_plan_id) {
        activation = await activateSubscriptionTx(client, {
          userId: req.user.id,
          planId: p.membership_plan_id,
          paymentId: p.id,
        });
      }

      return { payment: p, activation, meetupCheckinDispatch };
    });

    if (result.meetupCheckinDispatch) {
      await dispatchMeetupPinAlerts(result.meetupCheckinDispatch);
    }

    await createNotification({
      userId: req.user.id,
      type: 'payment_verified',
      title: 'Payment Verified & Activated',
      body: result.activation
        ? `${result.activation.planName} activated! Payment ₹${result.payment.amount_inr} (${verification.paymentId}) verified.`
        : `Your payment of ₹${result.payment.amount_inr} (${verification.paymentId}) has been verified.`,
      link: '/dashboard',
    });

    res.json({ verified: true, payment: result.payment, activation: result.activation });
  } catch (err) {
    console.error('Verify payment error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Payment verification failed' });
  }
});

// Razorpay Webhook (expects raw Buffer body mounted before express.json in server.js)
export async function razorpayWebhookHandler(req, res) {
  try {
    const sig = req.headers['x-razorpay-signature'];
    const check = verifyRazorpayWebhookSignature(req.body, sig);
    if (!check.configured) {
      return res.status(503).json({ error: 'Razorpay webhook secret is not configured' });
    }
    if (!check.valid) {
      return res.status(400).json({ error: 'Invalid webhook signature' });
    }

    const event = Buffer.isBuffer(req.body) ? JSON.parse(check.rawBody) : req.body;
    const payEntity = event?.payload?.payment?.entity;

    if ((event?.event === 'payment.captured' || event?.event === 'order.paid') && payEntity?.order_id) {
      let meetupDispatch = null;
      await withTransaction(async (client) => {
        const orderRes = await client.query(
          'SELECT * FROM payments WHERE razorpay_order_id = $1 FOR UPDATE',
          [payEntity.order_id]
        );
        if (!orderRes.rows.length) return;
        const p = orderRes.rows[0];
        if (p.status === 'verified') return;

        await client.query(
          `UPDATE payments
           SET razorpay_payment_id = $1,
               payment_method = $2,
               status = 'verified',
               gateway_payload = $3::jsonb
           WHERE id = $4`,
          [payEntity.id, payEntity.method || null, JSON.stringify(event), p.id]
        );

        if (p.payment_type === 'booking' && p.booking_id) {
          await client.query(`UPDATE bookings SET payment_status = 'paid', updated_at = NOW() WHERE id = $1`, [
            p.booking_id,
          ]);
          const pinRes = await ensureMeetupCheckinCodes(client, p.booking_id);
          if (pinRes.generated) meetupDispatch = pinRes.dispatchPayload;
        } else if (p.payment_type === 'membership' && p.membership_plan_id) {
          await activateSubscriptionTx(client, {
            userId: p.user_id,
            planId: p.membership_plan_id,
            paymentId: p.id,
          });
        }
      });
      if (meetupDispatch) {
        await dispatchMeetupPinAlerts(meetupDispatch);
      }
    }

    res.json({ received: true });
  } catch (err) {
    console.error('Webhook processing error:', err);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
}

router.get('/my', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT p.*, b.booking_code, mp.name AS plan_name
       FROM payments p
       LEFT JOIN bookings b ON b.id = p.booking_id
       LEFT JOIN membership_plans mp ON mp.id = p.membership_plan_id
       WHERE p.user_id = $1
       ORDER BY p.created_at DESC`,
      [req.user.id]
    );
    res.json({ payments: rows, razorpayConfigured: isRazorpayConfigured() });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load payment history' });
  }
});

export default router;
