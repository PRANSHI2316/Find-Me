-- PlusOne Social Companionship Platform Schema

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  supabase_uid UUID UNIQUE,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) UNIQUE NOT NULL,
  phone VARCHAR(24) UNIQUE,
  password_hash TEXT,
  role VARCHAR(20) NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'companion', 'admin')),
  dob DATE,
  gender VARCHAR(20),
  is_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  kyc_status VARCHAR(20) NOT NULL DEFAULT 'unsubmitted' CHECK (kyc_status IN ('unsubmitted', 'pending', 'approved', 'rejected')),
  verification_code VARCHAR(16),
  reset_token VARCHAR(128),
  reset_token_expires TIMESTAMPTZ,
  avatar_url TEXT,
  city VARCHAR(80),
  bio TEXT,
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS otp_verifications (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  target VARCHAR(180) NOT NULL,
  channel VARCHAR(16) NOT NULL CHECK (channel IN ('email', 'phone')),
  purpose VARCHAR(32) NOT NULL CHECK (purpose IN ('register', 'verify', 'password_reset')),
  otp_hash VARCHAR(128) NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 5,
  expires_at TIMESTAMPTZ NOT NULL,
  last_sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_lookup ON otp_verifications(target, channel, purpose, created_at DESC);

CREATE TABLE IF NOT EXISTS kyc_verifications (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  legal_name VARCHAR(150) NOT NULL,
  dob DATE NOT NULL,
  id_type VARCHAR(30) NOT NULL CHECK (id_type IN ('aadhaar', 'passport', 'driving_licence', 'voter_id')),
  id_number_encrypted TEXT NOT NULL,
  id_number_masked VARCHAR(40) NOT NULL,
  document_path TEXT NOT NULL,
  selfie_path TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  provider_name VARCHAR(160),
  provider_reference VARCHAR(120),
  reviewed_by INT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kyc_user ON kyc_verifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS cities (
  id SERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(80) UNIQUE NOT NULL,
  state VARCHAR(80),
  tagline VARCHAR(200),
  image_url TEXT,
  popular_spots JSONB NOT NULL DEFAULT '[]',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS activities (
  id SERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(80) UNIQUE NOT NULL,
  icon VARCHAR(50) NOT NULL DEFAULT 'Sparkles',
  description TEXT,
  default_min_price INT NOT NULL DEFAULT 299,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS companion_profiles (
  id SERIAL PRIMARY KEY,
  user_id INT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  display_name VARCHAR(100) NOT NULL,
  dob DATE NOT NULL,
  age INT NOT NULL CHECK (age >= 18),
  gender VARCHAR(20) NOT NULL CHECK (gender IN ('female', 'male', 'non-binary')),
  city_id INT REFERENCES cities(id) ON DELETE SET NULL,
  headline VARCHAR(200),
  bio TEXT,
  interests JSONB NOT NULL DEFAULT '[]',
  languages JSONB NOT NULL DEFAULT '[]',
  photos JSONB NOT NULL DEFAULT '[]',
  gov_id_url TEXT,
  selfie_url TEXT,
  approval_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  availability_schedule JSONB NOT NULL DEFAULT '{}',
  starting_price INT NOT NULL DEFAULT 499,
  rating_avg NUMERIC(3,2) NOT NULL DEFAULT 0.00,
  review_count INT NOT NULL DEFAULT 0,
  popularity_score INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS companion_activities (
  id SERIAL PRIMARY KEY,
  companion_id INT NOT NULL REFERENCES companion_profiles(id) ON DELETE CASCADE,
  activity_id INT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  price_inr INT NOT NULL CHECK (price_inr >= 0),
  duration_label VARCHAR(50) NOT NULL DEFAULT '2 Hours',
  notes TEXT,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE(companion_id, activity_id)
);

CREATE TABLE IF NOT EXISTS membership_plans (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(80) UNIQUE NOT NULL,
  price_inr INT NOT NULL CHECK (price_inr >= 0),
  duration_days INT NOT NULL CHECK (duration_days > 0),
  description TEXT,
  features JSONB NOT NULL DEFAULT '[]',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_memberships (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id INT NOT NULL REFERENCES membership_plans(id),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'cancelled')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  payment_id INT
);

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  booking_code VARCHAR(32) UNIQUE NOT NULL,
  customer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  companion_id INT NOT NULL REFERENCES companion_profiles(id) ON DELETE CASCADE,
  activity_id INT REFERENCES activities(id) ON DELETE SET NULL,
  activity_name VARCHAR(100) NOT NULL,
  booking_date DATE NOT NULL,
  start_time VARCHAR(16) NOT NULL,
  duration_hours INT NOT NULL DEFAULT 2,
  public_venue VARCHAR(255) NOT NULL,
  notes TEXT,
  activity_price_inr INT NOT NULL CHECK (activity_price_inr >= 0),
  platform_fee_inr INT NOT NULL DEFAULT 0 CHECK (platform_fee_inr >= 0),
  total_amount_inr INT NOT NULL CHECK (total_amount_inr >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled', 'completed')),
  payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'refunded')),
  customer_checkin_otp VARCHAR(6),
  companion_checkin_otp VARCHAR(6),
  customer_verified_companion BOOLEAN NOT NULL DEFAULT FALSE,
  customer_verified_at TIMESTAMPTZ,
  companion_verified_customer BOOLEAN NOT NULL DEFAULT FALSE,
  companion_verified_at TIMESTAMPTZ,
  customer_checkin_attempts INT NOT NULL DEFAULT 0,
  companion_checkin_attempts INT NOT NULL DEFAULT 0,
  checkin_codes_generated_at TIMESTAMPTZ,
  cancelled_by INT REFERENCES users(id),
  cancellation_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_no_double_booking
  ON bookings (companion_id, booking_date, start_time)
  WHERE status IN ('pending', 'accepted');

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id INT REFERENCES bookings(id) ON DELETE SET NULL,
  membership_plan_id INT REFERENCES membership_plans(id) ON DELETE SET NULL,
  payment_type VARCHAR(20) NOT NULL CHECK (payment_type IN ('booking', 'membership')),
  razorpay_order_id VARCHAR(120) UNIQUE,
  razorpay_payment_id VARCHAR(120),
  razorpay_signature VARCHAR(256),
  payment_method VARCHAR(40),
  amount_inr INT NOT NULL CHECK (amount_inr >= 0),
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  status VARCHAR(20) NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'verified', 'failed')),
  gateway_payload JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_razorpay_payment_id
  ON payments(razorpay_payment_id)
  WHERE razorpay_payment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  booking_id INT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  sender_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_booking ON messages(booking_id, created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(40) NOT NULL,
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  link VARCHAR(255),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS favourites (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  companion_id INT NOT NULL REFERENCES companion_profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, companion_id)
);

CREATE TABLE IF NOT EXISTS reviews (
  id SERIAL PRIMARY KEY,
  booking_id INT UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  companion_id INT NOT NULL REFERENCES companion_profiles(id) ON DELETE CASCADE,
  customer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reports_blocks (
  id SERIAL PRIMARY KEY,
  reporter_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id INT REFERENCES bookings(id) ON DELETE SET NULL,
  action_type VARCHAR(20) NOT NULL CHECK (action_type IN ('report', 'block')),
  reason VARCHAR(120) NOT NULL,
  details TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'resolved', 'dismissed')),
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_settings (
  key VARCHAR(80) PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS faqs (
  id SERIAL PRIMARY KEY,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'General',
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL,
  subject VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
