import express from 'express';
import path from 'path';
import { query, withTransaction } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { kycUploadMiddleware } from '../middleware/upload.js';
import { encryptSensitiveText, maskIdNumber } from '../utils/crypto.js';
import { createNotification } from '../utils/notify.js';
import { env } from '../config/env.js';

const router = express.Router();

const ALLOWED_ID_TYPES = new Set(['aadhaar', 'passport', 'driving_licence', 'voter_id']);

function computeAge(dobStr) {
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return null;
  return Math.floor((Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
}

function validateIdFormat(idType, rawNumber) {
  const clean = String(rawNumber || '').replace(/[\s-]+/g, '').toUpperCase();
  if (idType === 'aadhaar') return /^\d{12}$/.test(clean);
  if (idType === 'passport') return /^[A-Z0-9]{7,12}$/.test(clean);
  if (idType === 'driving_licence') return /^[A-Z0-9]{8,20}$/.test(clean);
  if (idType === 'voter_id') return /^[A-Z]{3}\d{7}$|^[A-Z0-9]{8,14}$/.test(clean);
  return false;
}

// Get current user's KYC status (never exposes private storage paths or decrypted ID numbers)
router.get('/me', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT id, legal_name, dob, id_type, id_number_masked, status, rejection_reason,
              provider_name, reviewed_at, created_at, updated_at
       FROM kyc_verifications
       WHERE user_id = $1
       ORDER BY created_at DESC LIMIT 1`,
      [req.user.id]
    );
    res.json({
      kycStatus: req.user.kyc_status,
      kyc: rows[0] || null,
      authorizedProviderConfigured: Boolean(env.kycProvider && env.kycApiKey),
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load KYC status' });
  }
});

// Submit or Resubmit KYC Documents into private storage
router.post(
  '/submit',
  authenticate,
  kycUploadMiddleware.fields([
    { name: 'document', maxCount: 1 },
    { name: 'selfie', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const { legalName, dob, idType, idNumber } = req.body;
      const docFile = req.files?.document?.[0];
      const selfieFile = req.files?.selfie?.[0];

      if (!legalName || !dob || !idType || !idNumber || !docFile) {
        return res.status(400).json({
          error: 'Legal Name, Date of Birth, Government ID Type, ID Number, and ID Document upload are required.',
        });
      }
      if (!ALLOWED_ID_TYPES.has(idType)) {
        return res.status(400).json({ error: 'Unsupported Government ID type' });
      }
      const age = computeAge(dob);
      if (age === null || age < 18) {
        return res.status(400).json({ error: 'Strict 18+ requirement: KYC applicants must be at least 18 years old.' });
      }
      if (!validateIdFormat(idType, idNumber)) {
        return res.status(400).json({
          error:
            idType === 'aadhaar'
              ? 'Please enter a valid 12-digit Aadhaar number (stored encrypted & masked; never verified without an authorized provider).'
              : 'Please enter a valid Government ID number.',
        });
      }

      if (req.user.kyc_status === 'approved') {
        return res.status(400).json({ error: 'Your KYC is already approved.' });
      }
      if (req.user.kyc_status === 'pending') {
        return res.status(400).json({ error: 'Your KYC submission is currently pending admin review.' });
      }

      const encryptedNumber = encryptSensitiveText(idNumber.trim());
      const maskedNumber = maskIdNumber(idType, idNumber);
      const docFilename = path.basename(docFile.path);
      const selfieFilename = selfieFile ? path.basename(selfieFile.path) : null;

      // Never claim automated Aadhaar verification without an authorized KYC provider
      const providerName =
        env.kycProvider && env.kycApiKey ? env.kycProvider : 'Manual Admin Review (No UIDAI/KYC API)';

      const record = await withTransaction(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO kyc_verifications
            (user_id, legal_name, dob, id_type, id_number_encrypted, id_number_masked, document_path, selfie_path, status, provider_name)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9)
           RETURNING id, legal_name, dob, id_type, id_number_masked, status, provider_name, created_at`,
          [
            req.user.id,
            legalName.trim(),
            dob,
            idType,
            encryptedNumber,
            maskedNumber,
            docFilename,
            selfieFilename,
            providerName,
          ]
        );

        await client.query(`UPDATE users SET kyc_status = 'pending', updated_at = NOW() WHERE id = $1`, [
          req.user.id,
        ]);

        return rows[0];
      });

      const admins = await query(`SELECT id FROM users WHERE role = 'admin'`);
      for (const adm of admins.rows) {
        await createNotification({
          userId: adm.id,
          type: 'kyc_submission',
          title: 'New KYC Verification Submitted',
          body: `${legalName.trim()} submitted ${idType.replace('_', ' ').toUpperCase()} (${maskedNumber}) for KYC review.`,
          link: '/admin',
        });
      }

      res.status(201).json({
        kyc: record,
        message: 'KYC documents submitted securely to private storage. Status is now Pending admin review.',
      });
    } catch (err) {
      console.error('KYC submit error:', err);
      res.status(500).json({ error: 'Failed to submit KYC documents' });
    }
  }
);

export default router;
