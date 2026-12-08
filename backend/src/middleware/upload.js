import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const uploadsRoot = path.resolve(__dirname, '../../uploads');
export const privateKycRoot = path.resolve(__dirname, '../../private_kyc');

for (const folder of ['profiles', 'verification', 'avatars']) {
  fs.mkdirSync(path.join(uploadsRoot, folder), { recursive: true });
}
fs.mkdirSync(privateKycRoot, { recursive: true });

const hasCloudinary =
  Boolean(env.cloudinaryCloudName) &&
  Boolean(env.cloudinaryApiKey) &&
  Boolean(env.cloudinaryApiSecret);

if (hasCloudinary) {
  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
  });
}

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/pjpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);
const ALLOWED_KYC_MIME = new Set([
  'image/jpeg',
  'image/pjpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'application/pdf',
]);
const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.avif', '.gif']);
const ALLOWED_KYC_EXTS = new Set(['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.avif', '.pdf']);

function resolveSafeExt(originalName, allowedExts, fallbackExt = '.jpg') {
  const ext = path.extname(String(originalName || '')).toLowerCase();
  return allowedExts.has(ext) ? ext : fallbackExt;
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const sub =
      file.fieldname === 'govId' || file.fieldname === 'selfie'
        ? 'verification'
        : file.fieldname === 'avatar' || file.fieldname === 'profilePicture'
        ? 'avatars'
        : 'profiles';
    cb(null, path.join(uploadsRoot, sub));
  },
  filename: (_req, file, cb) => {
    const safeExt = resolveSafeExt(file.originalname, ALLOWED_IMAGE_EXTS, '.jpg');
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

export const uploadMiddleware = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: 8 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    if (!ALLOWED_IMAGE_MIME.has(file.mimetype) && !ALLOWED_IMAGE_EXTS.has(ext)) {
      return cb(Object.assign(new Error('Only JPG, PNG, WEBP, AVIF, or GIF images up to 10MB are allowed'), { status: 400 }));
    }
    cb(null, true);
  },
});

// Private KYC Storage — NEVER exposed via static /uploads
const privateKycStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, privateKycRoot);
  },
  filename: (_req, file, cb) => {
    const safeExt = resolveSafeExt(file.originalname, ALLOWED_KYC_EXTS, '.jpg');
    cb(null, `kyc-${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`);
  },
});

export const kycUploadMiddleware = multer({
  storage: privateKycStorage,
  limits: { fileSize: 10 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    if (!ALLOWED_KYC_MIME.has(file.mimetype) && !ALLOWED_KYC_EXTS.has(ext)) {
      return cb(Object.assign(new Error('KYC documents must be JPG, PNG, WEBP, AVIF, or PDF up to 10MB'), { status: 400 }));
    }
    cb(null, true);
  },
});

export async function resolveStoredFileUrl(file, folder = 'profiles') {
  if (!file) return null;
  if (hasCloudinary) {
    try {
      const result = await cloudinary.uploader.upload(file.path, {
        folder: `plusone/${folder}`,
        resource_type: 'image',
      });
      fs.unlink(file.path, () => {});
      return result.secure_url;
    } catch (err) {
      console.warn('Cloudinary upload failed, falling back to local upload:', err.message);
    }
  }
  const rel = path.relative(uploadsRoot, file.path).replace(/\\/g, '/');
  return `/uploads/${rel}`;
}
