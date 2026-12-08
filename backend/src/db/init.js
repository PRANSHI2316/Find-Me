import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from '../config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function initSchema() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(sql);

  // Safe forward migrations for existing databases
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS supabase_uid UUID UNIQUE;
    ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS dob DATE;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS gender VARCHAR(20);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status VARCHAR(20) NOT NULL DEFAULT 'unsubmitted';
    ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_method VARCHAR(40);
    ALTER TABLE kyc_verifications ALTER COLUMN provider_name TYPE VARCHAR(160);
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS customer_checkin_otp VARCHAR(6);
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS companion_checkin_otp VARCHAR(6);
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS customer_verified_companion BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS customer_verified_at TIMESTAMPTZ;
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS companion_verified_customer BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS companion_verified_at TIMESTAMPTZ;
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS customer_checkin_attempts INT NOT NULL DEFAULT 0;
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS companion_checkin_attempts INT NOT NULL DEFAULT 0;
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS checkin_codes_generated_at TIMESTAMPTZ;
  `);

  console.log('Database schema initialized.');
}

if (process.argv[1] && process.argv[1].endsWith('init.js')) {
  initSchema()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Failed to initialize schema:', err);
      process.exit(1);
    });
}
