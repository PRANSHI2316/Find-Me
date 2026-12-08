import crypto from 'crypto';
import { query, withTransaction } from '../config/db.js';
import { createNotification, getSocketIo } from '../utils/notify.js';
import { isEmailConfigured, sendMeetupPinEmail } from './emailService.js';

export const MAX_CHECKIN_ATTEMPTS = 5;

export function generateSafetyPin() {
  return String(crypto.randomInt(1000, 10000));
}

function timingSafeMatchPin(expected, candidate) {
  const a = Buffer.from(String(expected || ''), 'utf8');
  const b = Buffer.from(String(candidate || ''), 'utf8');
  if (!a.length || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Strips raw cross-party meetup PINs and exposes only the viewer's own PIN
 * plus mutual check-in verification booleans.
 */
export function formatBookingForViewer(booking, viewerRole = 'customer') {
  if (!booking) return booking;
  const {
    customer_checkin_otp,
    companion_checkin_otp,
    ...rest
  } = booking;

  const customerVerifiedCompanion = Boolean(booking.customer_verified_companion);
  const companionVerifiedCustomer = Boolean(booking.companion_verified_customer);
  const mutualVerified = customerVerifiedCompanion && companionVerifiedCustomer;
  const hasCheckinCodes = Boolean(customer_checkin_otp && companion_checkin_otp);

  if (viewerRole === 'admin') {
    return {
      ...rest,
      has_checkin_codes: hasCheckinCodes,
      mutual_checkin_verified: mutualVerified,
    };
  }

  const isPartner = viewerRole === 'partner' || viewerRole === 'companion';
  return {
    ...rest,
    has_checkin_codes: hasCheckinCodes,
    my_checkin_otp: isPartner ? companion_checkin_otp || null : customer_checkin_otp || null,
    partner_verified_by_me: isPartner ? companionVerifiedCustomer : customerVerifiedCompanion,
    my_checkin_verified_by_partner: isPartner ? customerVerifiedCompanion : companionVerifiedCustomer,
    mutual_checkin_verified: mutualVerified,
  };
}

/**
 * Ensures both Rapido-style 4-digit meetup PINs exist once a booking is BOTH
 * accepted and paid. Returns metadata for post-commit notifications/emails.
 */
export async function ensureMeetupCheckinCodes(client, bookingId) {
  const run = client ? client.query.bind(client) : query;

  const { rows } = await run(
    `SELECT b.*,
            cu.name AS customer_name, cu.email AS customer_email,
            cp.user_id AS companion_user_id, cp.display_name AS companion_name,
            pu.email AS companion_email
     FROM bookings b
     JOIN users cu ON cu.id = b.customer_id
     JOIN companion_profiles cp ON cp.id = b.companion_id
     JOIN users pu ON pu.id = cp.user_id
     WHERE b.id = $1`,
    [Number(bookingId)]
  );

  if (!rows.length) return { generated: false, booking: null };
  const b = rows[0];

  if (b.status !== 'accepted' || b.payment_status !== 'paid') {
    return { generated: false, booking: b };
  }

  if (b.customer_checkin_otp && b.companion_checkin_otp) {
    return { generated: false, booking: b };
  }

  const customerPin = generateSafetyPin();
  let companionPin = generateSafetyPin();
  while (companionPin === customerPin) {
    companionPin = generateSafetyPin();
  }

  const { rows: updatedRows } = await run(
    `UPDATE bookings
     SET customer_checkin_otp = COALESCE(customer_checkin_otp, $1),
         companion_checkin_otp = COALESCE(companion_checkin_otp, $2),
         checkin_codes_generated_at = COALESCE(checkin_codes_generated_at, NOW()),
         updated_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [customerPin, companionPin, b.id]
  );

  const updated = {
    ...b,
    ...updatedRows[0],
  };

  return {
    generated: true,
    booking: updated,
    dispatchPayload: {
      bookingId: updated.id,
      bookingCode: updated.booking_code,
      activityName: updated.activity_name,
      bookingDate: updated.booking_date,
      startTime: updated.start_time,
      publicVenue: updated.public_venue,
      customerId: updated.customer_id,
      customerName: updated.customer_name,
      customerEmail: updated.customer_email,
      customerPin: updated.customer_checkin_otp,
      companionUserId: updated.companion_user_id,
      companionName: updated.companion_name,
      companionEmail: updated.companion_email,
      companionPin: updated.companion_checkin_otp,
    },
  };
}

export async function dispatchMeetupPinAlerts(dispatchPayload) {
  if (!dispatchPayload) return;
  const p = dispatchPayload;

  await Promise.all([
    createNotification({
      userId: p.customerId,
      type: 'meetup_otp',
      title: `Your Safety Meetup PIN: ${p.customerPin}`,
      body: `Booking ${p.bookingCode}: Share PIN ${p.customerPin} with ${p.companionName} when you meet in person, and enter ${p.companionName}'s PIN in your dashboard.`,
      link: '/dashboard?tab=bookings',
    }),
    createNotification({
      userId: p.companionUserId,
      type: 'meetup_otp',
      title: `Your Safety Meetup PIN: ${p.companionPin}`,
      body: `Booking ${p.bookingCode}: Share PIN ${p.companionPin} with ${p.customerName} when you meet in person, and enter ${p.customerName}'s PIN in your Partner Hub.`,
      link: '/partner-dashboard',
    }),
  ]);

  const io = getSocketIo();
  if (io) {
    io.to(`user:${p.customerId}`).emit('booking:checkin_updated', { bookingId: p.bookingId });
    io.to(`user:${p.companionUserId}`).emit('booking:checkin_updated', { bookingId: p.bookingId });
  }

  if (isEmailConfigured()) {
    Promise.allSettled([
      p.customerEmail
        ? sendMeetupPinEmail({
            to: p.customerEmail,
            recipientName: p.customerName,
            counterpartyName: p.companionName,
            bookingCode: p.bookingCode,
            activityName: p.activityName,
            publicVenue: p.publicVenue,
            bookingDate: p.bookingDate,
            startTime: p.startTime,
            pin: p.customerPin,
          })
        : Promise.resolve(),
      p.companionEmail
        ? sendMeetupPinEmail({
            to: p.companionEmail,
            recipientName: p.companionName,
            counterpartyName: p.customerName,
            bookingCode: p.bookingCode,
            activityName: p.activityName,
            publicVenue: p.publicVenue,
            bookingDate: p.bookingDate,
            startTime: p.startTime,
            pin: p.companionPin,
          })
        : Promise.resolve(),
    ]).catch(() => {});
  }
}

export async function verifyMeetupCheckinPin({ bookingId, actorUserId, code }) {
  const cleanCode = String(code || '').trim();
  if (!/^\d{4,6}$/.test(cleanCode)) {
    throw Object.assign(new Error('Please enter the 4-digit meetup safety code from the other person.'), {
      status: 400,
    });
  }

  const outcome = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT b.*, cp.user_id AS companion_user_id, cp.display_name AS companion_name, cu.name AS customer_name
       FROM bookings b
       JOIN companion_profiles cp ON cp.id = b.companion_id
       JOIN users cu ON cu.id = b.customer_id
       WHERE b.id = $1
       FOR UPDATE`,
      [Number(bookingId)]
    );

    if (!rows.length) {
      throw Object.assign(new Error('Booking not found'), { status: 404 });
    }
    const b = rows[0];

    const isCustomer = b.customer_id === actorUserId;
    const isPartner = b.companion_user_id === actorUserId;
    if (!isCustomer && !isPartner) {
      throw Object.assign(new Error('You are not authorized to verify check-in for this booking'), {
        status: 403,
      });
    }

    if (b.status !== 'accepted') {
      throw Object.assign(new Error('In-person verification is only active for accepted meetups.'), {
        status: 400,
      });
    }
    if (b.payment_status !== 'paid') {
      throw Object.assign(new Error('Booking payment must be completed before meetup verification.'), {
        status: 400,
      });
    }
    if (!b.customer_checkin_otp || !b.companion_checkin_otp) {
      throw Object.assign(new Error('Meetup safety codes have not been generated yet.'), { status: 400 });
    }

    if (isCustomer) {
      if (b.customer_verified_companion) {
        return { booking: b, viewerRole: 'customer', alreadyVerified: true };
      }
      if (b.customer_checkin_attempts >= MAX_CHECKIN_ATTEMPTS) {
        throw Object.assign(
          new Error('Maximum verification attempts reached. Contact Find Me safety support if details do not match.'),
          { status: 429 }
        );
      }
      if (!timingSafeMatchPin(b.companion_checkin_otp, cleanCode)) {
        const nextAttempts = b.customer_checkin_attempts + 1;
        await client.query(
          'UPDATE bookings SET customer_checkin_attempts = $1, updated_at = NOW() WHERE id = $2',
          [nextAttempts, b.id]
        );
        const left = Math.max(0, MAX_CHECKIN_ATTEMPTS - nextAttempts);
        throw Object.assign(
          new Error(
            left > 0
              ? `Incorrect code from ${b.companion_name}. ${left} attempt${left === 1 ? '' : 's'} remaining.`
              : 'Incorrect code. Maximum safety check attempts reached.'
          ),
          { status: 400 }
        );
      }

      const { rows: upd } = await client.query(
        `UPDATE bookings
         SET customer_verified_companion = TRUE, customer_verified_at = NOW(), updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [b.id]
      );
      return {
        booking: { ...b, ...upd[0] },
        viewerRole: 'customer',
        alreadyVerified: false,
        otherUserId: b.companion_user_id,
        verifierName: b.customer_name,
        counterpartyName: b.companion_name,
      };
    }

    // Companion verifying Customer's code
    if (b.companion_verified_customer) {
      return { booking: b, viewerRole: 'partner', alreadyVerified: true };
    }
    if (b.companion_checkin_attempts >= MAX_CHECKIN_ATTEMPTS) {
      throw Object.assign(
        new Error('Maximum verification attempts reached. Contact Find Me safety support if details do not match.'),
        { status: 429 }
      );
    }
    if (!timingSafeMatchPin(b.customer_checkin_otp, cleanCode)) {
      const nextAttempts = b.companion_checkin_attempts + 1;
      await client.query(
        'UPDATE bookings SET companion_checkin_attempts = $1, updated_at = NOW() WHERE id = $2',
        [nextAttempts, b.id]
      );
      const left = Math.max(0, MAX_CHECKIN_ATTEMPTS - nextAttempts);
      throw Object.assign(
        new Error(
          left > 0
            ? `Incorrect code from ${b.customer_name}. ${left} attempt${left === 1 ? '' : 's'} remaining.`
            : 'Incorrect code. Maximum safety check attempts reached.'
        ),
        { status: 400 }
      );
    }

    const { rows: upd } = await client.query(
      `UPDATE bookings
       SET companion_verified_customer = TRUE, companion_verified_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [b.id]
    );
    return {
      booking: { ...b, ...upd[0] },
      viewerRole: 'partner',
      alreadyVerified: false,
      otherUserId: b.customer_id,
      verifierName: b.companion_name,
      counterpartyName: b.customer_name,
    };
  });

  if (!outcome.alreadyVerified && outcome.otherUserId) {
    const mutual = Boolean(
      outcome.booking.customer_verified_companion && outcome.booking.companion_verified_customer
    );
    await createNotification({
      userId: outcome.otherUserId,
      type: 'meetup_verified',
      title: mutual ? 'Mutual Safety Verification Complete ✓' : 'In-Person Code Verified',
      body: mutual
        ? `${outcome.verifierName} verified your safety PIN for ${outcome.booking.booking_code}. Both sides are now mutually verified in person!`
        : `${outcome.verifierName} verified your safety PIN for ${outcome.booking.booking_code}. Make sure you also enter ${outcome.verifierName}'s PIN on your screen.`,
      link: outcome.viewerRole === 'customer' ? '/partner-dashboard' : '/dashboard?tab=bookings',
    });

    const io = getSocketIo();
    if (io) {
      io.to(`user:${outcome.booking.customer_id}`).emit('booking:checkin_updated', {
        bookingId: outcome.booking.id,
        mutualVerified: mutual,
      });
      io.to(`user:${outcome.booking.companion_user_id}`).emit('booking:checkin_updated', {
        bookingId: outcome.booking.id,
        mutualVerified: mutual,
      });
    }
  }

  const formatted = formatBookingForViewer(outcome.booking, outcome.viewerRole);
  return {
    booking: formatted,
    mutualVerified: formatted.mutual_checkin_verified,
    message: outcome.alreadyVerified
      ? 'You already verified this meetup code.'
      : formatted.mutual_checkin_verified
      ? 'Both sides verified in person! Safe meetup confirmed.'
      : `${outcome.counterpartyName}'s safety code verified! Ask them to enter your PIN on their phone to complete mutual verification.`,
  };
}
