import crypto from 'crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env.js';

export function isRazorpayConfigured() {
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
}

export function getPaymentProviderName() {
  return isRazorpayConfigured() ? 'razorpay' : 'mock';
}

function getRazorpayClient() {
  if (!isRazorpayConfigured()) return null;
  return new Razorpay({
    key_id: env.razorpayKeyId,
    key_secret: env.razorpayKeySecret,
  });
}

export function getPaymentGatewayConfig() {
  const razorpayConfigured = isRazorpayConfigured();
  return {
    provider: getPaymentProviderName(),
    configured: true,
    razorpayConfigured,
    mockEnabled: !razorpayConfigured,
    keyId: env.razorpayKeyId || null,
    currency: 'INR',
    supportedMethods: ['UPI', 'Debit Card', 'Credit Card', 'Net Banking', 'Wallets'],
  };
}

export async function createGatewayOrder({ amountInr, receipt, notes = {} }) {
  const client = getRazorpayClient();
  if (!client) {
    const mockOrderId = `order_mock_${crypto.randomBytes(6).toString('hex')}`;
    return {
      provider: 'mock',
      keyId: null,
      order: {
        id: mockOrderId,
        entity: 'order',
        amount: amountInr * 100,
        amount_paid: 0,
        amount_due: amountInr * 100,
        currency: 'INR',
        receipt: receipt.slice(0, 40),
        status: 'created',
        notes,
        provider: 'mock',
      },
    };
  }

  const order = await client.orders.create({
    amount: amountInr * 100,
    currency: 'INR',
    receipt: receipt.slice(0, 40),
    notes,
  });

  return {
    provider: 'razorpay',
    keyId: env.razorpayKeyId,
    order,
  };
}

export async function verifyGatewayPayment({
  orderId,
  paymentId,
  signature,
  paymentMethod = null,
}) {
  if (!isRazorpayConfigured()) {
    // Simulated placeholder verification is only permitted when live Razorpay keys are unset
    const resolvedPaymentId = paymentId || `pay_mock_${crypto.randomBytes(6).toString('hex')}`;
    const resolvedSignature = signature || `sig_mock_${crypto.randomBytes(8).toString('hex')}`;
    return {
      verified: true,
      provider: 'mock',
      paymentId: resolvedPaymentId,
      signature: resolvedSignature,
      paymentMethod: paymentMethod || 'mock_checkout',
    };
  }

  if (!orderId || !paymentId || !signature) {
    return { verified: false, error: 'Missing Razorpay verification parameters' };
  }

  const expectedSig = crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  if (expectedSig !== signature) {
    return { verified: false, error: 'Payment signature verification failed' };
  }

  let resolvedMethod = paymentMethod;
  try {
    const client = getRazorpayClient();
    if (client) {
      const rzpPay = await client.payments.fetch(paymentId);
      resolvedMethod = rzpPay?.method || resolvedMethod;
    }
  } catch {
    // Non-fatal metadata enrichment
  }

  return {
    verified: true,
    provider: 'razorpay',
    paymentId,
    signature,
    paymentMethod: resolvedMethod,
  };
}

export function verifyRazorpayWebhookSignature(rawBody, signature) {
  if (!env.razorpayWebhookSecret) {
    return { configured: false, valid: false };
  }
  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : JSON.stringify(rawBody);
  const expected = crypto.createHmac('sha256', env.razorpayWebhookSecret).update(bodyStr).digest('hex');
  return {
    configured: true,
    valid: Boolean(signature && signature === expected),
    rawBody: bodyStr,
  };
}
