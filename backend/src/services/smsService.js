import { env } from '../config/env.js';

export function isSmsConfigured() {
  if (env.smsProvider === 'twilio') {
    return Boolean(
      env.twilioAccountSid &&
        env.twilioAuthToken &&
        (env.twilioVerifyServiceSid || env.twilioFromNumber)
    );
  }
  if (env.smsProvider === 'fast2sms') {
    return Boolean(env.smsApiKey);
  }
  if (env.smsProvider === 'msg91') {
    return Boolean(env.smsApiKey && env.msg91TemplateId);
  }
  return false;
}

export async function sendOtpSms({ toPhone, otp }) {
  if (!isSmsConfigured()) {
    const err = new Error(
      env.smsProvider === 'msg91' && env.smsApiKey && !env.msg91TemplateId
        ? 'MSG91 requires MSG91_TEMPLATE_ID (a DLT-approved OTP template ID from MSG91 -> OTP) in backend/.env. For instant SMS testing without DLT, use SMS_PROVIDER=twilio.'
        : 'Real mobile SMS OTP provider is not configured. Set SMS_PROVIDER (twilio, fast2sms, or msg91) and provider credentials in backend/.env.'
    );
    err.status = 503;
    err.code = 'SMS_NOT_CONFIGURED';
    throw err;
  }

  const normalized = String(toPhone).trim();

  if (env.smsProvider === 'twilio') {
    const auth = Buffer.from(`${env.twilioAccountSid}:${env.twilioAuthToken}`).toString('base64');
    if (env.twilioVerifyServiceSid) {
      const body = new URLSearchParams({ To: normalized, Channel: 'sms' });
      const res = await fetch(
        `https://verify.twilio.com/v2/Services/${env.twilioVerifyServiceSid}/Verifications`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body,
        }
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Twilio Verify failed to send SMS OTP');
      }
      return { externalVerify: true };
    }

    const body = new URLSearchParams({
      To: normalized,
      From: env.twilioFromNumber,
      Body: `Your Find Me verification OTP is ${otp}. Valid for 5 minutes. Do not share this code.`,
    });
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${env.twilioAccountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      }
    );
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || 'Twilio failed to send SMS OTP');
    }
    return { externalVerify: false };
  }

  if (env.smsProvider === 'fast2sms') {
    const digitsOnly = normalized.replace(/^\+91/, '').replace(/\D/g, '');
    const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: env.smsApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        route: 'otp',
        variables_values: otp,
        numbers: digitsOnly,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.return === false) {
      throw new Error(data.message || 'Fast2SMS failed to send OTP');
    }
    return { externalVerify: false };
  }

  if (env.smsProvider === 'msg91') {
    const digitsOnly = normalized.replace(/\D/g, '');
    const payload = {
      mobile: digitsOnly,
      otp,
      ...(env.msg91TemplateId ? { template_id: env.msg91TemplateId } : {}),
    };
    const res = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        authkey: env.smsApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.type === 'error') {
      throw new Error(data.message || 'MSG91 failed to send OTP');
    }
    return { externalVerify: false };
  }

  throw new Error('Unsupported SMS_PROVIDER configured');
}

export async function verifyExternalSmsOtp({ toPhone, otp }) {
  if (env.smsProvider === 'twilio' && env.twilioVerifyServiceSid) {
    const auth = Buffer.from(`${env.twilioAccountSid}:${env.twilioAuthToken}`).toString('base64');
    const body = new URLSearchParams({ To: String(toPhone).trim(), Code: String(otp).trim() });
    const res = await fetch(
      `https://verify.twilio.com/v2/Services/${env.twilioVerifyServiceSid}/VerificationCheck`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      }
    );
    const data = await res.json().catch(() => ({}));
    return res.ok && data.status === 'approved';
  }
  return null;
}
