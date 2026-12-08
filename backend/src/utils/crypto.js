import crypto from 'crypto';
import { env } from '../config/env.js';

export function generateSecureOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(target, channel, purpose, otp) {
  return crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${String(target).trim().toLowerCase()}|${channel}|${purpose}|${String(otp).trim()}`)
    .digest('hex');
}

export function timingSafeEqualHex(hexA, hexB) {
  if (!hexA || !hexB || hexA.length !== hexB.length) return false;
  return crypto.timingSafeEqual(Buffer.from(hexA, 'hex'), Buffer.from(hexB, 'hex'));
}

function getKycKeyBuffer() {
  return crypto.scryptSync(env.kycEncryptionKey, 'plusone-kyc-aes-salt-v1', 32);
}

export function encryptSensitiveText(plainText) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKycKeyBuffer(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSensitiveText(cipherPayload) {
  const [ivHex, tagHex, dataHex] = String(cipherPayload).split(':');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getKycKeyBuffer(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function maskIdNumber(idType, rawNumber) {
  const clean = String(rawNumber || '').replace(/\s+/g, '').toUpperCase();
  const last4 = clean.slice(-4);
  if (idType === 'aadhaar') {
    return `XXXX-XXXX-${last4}`;
  }
  const maskedLen = Math.max(4, clean.length - 4);
  return `${'X'.repeat(maskedLen)}${last4}`;
}
