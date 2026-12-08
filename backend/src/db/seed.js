import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';
import { initSchema } from './init.js';
import { DEFAULT_SUBSCRIPTION_PLANS } from '../services/subscriptionService.js';

const CITIES = [
  { name: 'New Delhi', slug: 'new-delhi', state: 'Delhi NCR', tagline: 'Cafes in Khan Market, walks at Lodhi Garden & Connaught Place', spots: ['Connaught Place', 'Lodhi Garden', 'Khan Market', 'Hauz Khas Village', 'India Gate'], order: 1 },
  { name: 'Mumbai', slug: 'mumbai', state: 'Maharashtra', tagline: 'Marine Drive sunsets, Bandra cafes & Colaba art walks', spots: ['Marine Drive', 'Bandra Bandstand', 'Kala Ghoda', 'Juhu Beach', 'Lower Parel'], order: 2 },
  { name: 'Bangalore', slug: 'bangalore', state: 'Karnataka', tagline: 'Indiranagar coffee spots, Cubbon Park & Church Street', spots: ['Indiranagar', 'Cubbon Park', 'Church Street', 'Koramangala', 'UB City'], order: 3 },
  { name: 'Pune', slug: 'pune', state: 'Maharashtra', tagline: 'Koregaon Park cafes, FC Road & weekend cultural events', spots: ['Koregaon Park', 'FC Road', 'Viman Nagar', 'Baner High Street'], order: 4 },
  { name: 'Bhopal', slug: 'bhopal', state: 'Madhya Pradesh', tagline: 'Upper Lake evenings, DB Mall & heritage museum walks', spots: ['Upper Lake (Bhojtal)', 'DB City Mall', 'Van Vihar', 'New Market'], order: 5 },
  { name: 'Indore', slug: 'indore', state: 'Madhya Pradesh', tagline: 'Chappan Dukan food trails, Vijay Nagar cafes & Rajwada', spots: ['Chappan Dukan', 'Treasure Island Mall', 'Vijay Nagar', 'Sarafa Bazaar'], order: 6 },
  { name: 'Hyderabad', slug: 'hyderabad', state: 'Telangana', tagline: 'Jubilee Hills cafes, Necklace Road & Banjara Hills', spots: ['Jubilee Hills', 'Hussain Sagar', 'Gachibowli', 'Banjara Hills'], order: 7 },
  { name: 'Chennai', slug: 'chennai', state: 'Tamil Nadu', tagline: 'Marina Beach breeze, Besant Nagar & Express Avenue', spots: ['Besant Nagar', 'Marina Beach', 'Nungambakkam', 'Phoenix Marketcity'], order: 8 },
  { name: 'Jaipur', slug: 'jaipur', state: 'Rajasthan', tagline: 'C-Scheme cafes, heritage walls & Jawahar Circle evenings', spots: ['C-Scheme', 'Jawahar Circle', 'World Trade Park', 'Nahargarh Road'], order: 9 },
  { name: 'Kolkata', slug: 'kolkata', state: 'West Bengal', tagline: 'Park Street classics, Victoria Memorial & Salt Lake cafes', spots: ['Park Street', 'Victoria Memorial', 'South City Mall', 'Prinsep Ghat'], order: 10 },
  { name: 'Lucknow', slug: 'lucknow', state: 'Uttar Pradesh', tagline: 'Gomti Nagar lounges, Hazratganj strolls & Riverside', spots: ['Hazratganj', 'Gomti Nagar', 'Phoenix Palassio', 'Janeshwar Mishra Park'], order: 11 },
  { name: 'Noida', slug: 'noida', state: 'Uttar Pradesh', tagline: 'DLF Mall of India, Sector 18 & Botanical Garden', spots: ['Sector 18', 'DLF Mall of India', 'Sector 104 Cafes', 'Okhla Bird Sanctuary'], order: 12 },
];

const ACTIVITIES = [
  { name: 'Coffee Dates', slug: 'coffee-dates', icon: 'Coffee', description: 'Relaxed cafe conversations, specialty brews, and engaging company in public cafes.', minPrice: 349, order: 1 },
  { name: 'Movie Nights', slug: 'movie-nights', icon: 'Film', description: 'Catch the latest blockbuster or indie film together with lively post-movie discussions.', minPrice: 499, order: 2 },
  { name: 'Shopping', slug: 'shopping', icon: 'ShoppingBag', description: 'An honest style second-opinion for mall trips, festive outfits, or gift hunting.', minPrice: 449, order: 3 },
  { name: 'Dinner', slug: 'dinner', icon: 'Utensils', description: 'Enjoy great food and effortless conversation at a top restaurant or food street.', minPrice: 699, order: 4 },
  { name: 'Clubbing', slug: 'clubbing', icon: 'Music', description: 'Safe, fun company for weekend lounges, live music gigs, or social nights out.', minPrice: 899, order: 5 },
  { name: 'Wedding Events', slug: 'wedding-events', icon: 'Sparkles', description: 'A poised, well-dressed plus-one for weddings, receptions, and formal celebrations.', minPrice: 1299, order: 6 },
  { name: 'Travel & City Exploring', slug: 'city-exploring', icon: 'Compass', description: 'Discover heritage spots, art galleries, and iconic city landmarks with a local.', minPrice: 649, order: 7 },
  { name: 'Reels & Content Creation', slug: 'content-creation', icon: 'Video', description: 'Collaborate on Instagram Reels, YouTube vlogs, or street photography shoots.', minPrice: 799, order: 8 },
  { name: 'Video Call', slug: 'video-call', icon: 'PhoneCall', description: 'Friendly virtual catch-up, interview practice, or relaxed conversation from home.', minPrice: 199, order: 9 },
];

const DEMO_COMPANIONS = [
  {
    email: 'ananya.demo@plusone.in',
    phone: '+919800000101',
    name: 'Ananya Sharma',
    displayName: 'Ananya S.',
    dob: '2002-05-14',
    age: 24,
    gender: 'female',
    citySlug: 'new-delhi',
    headline: 'Art & specialty coffee enthusiast who loves Delhi book cafes',
    bio: 'Design graduate who enjoys exploring Khan Market bookstores, filter coffee, indie cinema, and photography walks around Lodhi Garden. Happy to be your cheerful plus-one for public outings.',
    interests: ['Specialty Coffee', 'Indie Films', 'Photography', 'Books', 'Art Galleries'],
    languages: ['English', 'Hindi'],
    photos: ['/images/companion-f1.jpg', '/images/hero-main.jpg'],
    prices: { 'coffee-dates': 399, 'movie-nights': 599, 'shopping': 549, 'dinner': 799, 'city-exploring': 699, 'video-call': 249 },
    popularity: 98,
  },
  {
    email: 'meera.demo@plusone.in',
    phone: '+919800000102',
    name: 'Meera Kapoor',
    displayName: 'Meera K.',
    dob: '2001-09-21',
    age: 25,
    gender: 'female',
    citySlug: 'new-delhi',
    headline: 'Foodie, concert lover & great shopping companion in Delhi NCR',
    bio: 'Marketing strategist who knows the best cafes in Hauz Khas and Connaught Place. Great listener, upbeat conversationalist, and always up for movies, live music, or weddings.',
    interests: ['Live Music', 'Fashion Styling', 'Street Food', 'Stand-up Comedy', 'Travel'],
    languages: ['English', 'Hindi', 'Punjabi'],
    photos: ['/images/companion-f2.jpg', '/images/hero-movie.jpg'],
    prices: { 'coffee-dates': 449, 'movie-nights': 649, 'shopping': 599, 'clubbing': 999, 'wedding-events': 1499, 'content-creation': 899 },
    popularity: 95,
  },
  {
    email: 'rhea.demo@plusone.in',
    phone: '+919800000103',
    name: 'Rhea Nair',
    displayName: 'Rhea N.',
    dob: '2003-01-18',
    age: 23,
    gender: 'female',
    citySlug: 'mumbai',
    headline: 'Marine Drive walks, Bandra cafes & Bollywood cinema buff',
    bio: 'Content creator based in Bandra. Love sunset walks, coastal cafes, thrift shopping, and helping creators film crisp Reels around South Mumbai.',
    interests: ['Content Creation', 'Cafes', 'Theatre', 'Sketching', 'Coastal Walks'],
    languages: ['English', 'Hindi', 'Malayalam'],
    photos: ['/images/companion-f1.jpg', '/images/companion-f2.jpg'],
    prices: { 'coffee-dates': 499, 'movie-nights': 699, 'dinner': 899, 'content-creation': 999, 'city-exploring': 799, 'video-call': 299 },
    popularity: 94,
  },
  {
    email: 'tara.demo@plusone.in',
    phone: '+919800000104',
    name: 'Tara Deshmukh',
    displayName: 'Tara D.',
    dob: '2000-11-08',
    age: 26,
    gender: 'female',
    citySlug: 'mumbai',
    headline: 'Poised wedding plus-one, fine dining & cultural events host',
    bio: 'Event coordinator in Mumbai who loves museum exhibitions at Kala Ghoda, festive gatherings, and lively dinner conversations.',
    interests: ['Fine Dining', 'Weddings & Events', 'Museums', 'Jazz', 'Reading'],
    languages: ['English', 'Hindi', 'Marathi'],
    photos: ['/images/companion-f2.jpg', '/images/hero-main.jpg'],
    prices: { 'coffee-dates': 549, 'dinner': 999, 'wedding-events': 1599, 'clubbing': 1099, 'shopping': 699 },
    popularity: 90,
  },
  {
    email: 'diya.demo@plusone.in',
    phone: '+919800000105',
    name: 'Diya Joshi',
    displayName: 'Diya J.',
    dob: '2002-07-02',
    age: 24,
    gender: 'female',
    citySlug: 'bhopal',
    headline: 'Upper Lake sunsets, photography walks & cozy Bhopal cafes',
    bio: 'Architecture student who enjoys quiet lakeside evenings at Bhojtal, cafe hopping, and weekend movie outings.',
    interests: ['Architecture', 'Lake Walks', 'Sketching', 'Cinema', 'Coffee'],
    languages: ['Hindi', 'English'],
    photos: ['/images/companion-f1.jpg'],
    prices: { 'coffee-dates': 349, 'movie-nights': 499, 'city-exploring': 599, 'shopping': 449, 'video-call': 199 },
    popularity: 86,
  },
  {
    email: 'isha.demo@plusone.in',
    phone: '+919800000106',
    name: 'Isha Verma',
    displayName: 'Isha V.',
    dob: '2001-03-27',
    age: 25,
    gender: 'female',
    citySlug: 'indore',
    headline: 'Chappan Dukan food explorer & upbeat weekend companion',
    bio: 'Always ready for food trails, mall shopping, reels shoots, and friendly evening conversations in Vijay Nagar.',
    interests: ['Food Trails', 'Reels', 'Shopping', 'Badminton', 'Music'],
    languages: ['Hindi', 'English'],
    photos: ['/images/companion-f2.jpg'],
    prices: { 'coffee-dates': 349, 'dinner': 649, 'shopping': 499, 'content-creation': 749, 'movie-nights': 499 },
    popularity: 88,
  },
  {
    email: 'aarav.demo@plusone.in',
    phone: '+919800000107',
    name: 'Aarav Malhotra',
    displayName: 'Aarav M.',
    dob: '2001-04-12',
    age: 25,
    gender: 'male',
    citySlug: 'new-delhi',
    headline: 'Film photographer, Lodhi Garden explorer & great coffee company',
    bio: 'Freelance photographer and cinephile in New Delhi. Enjoy helping people explore the city safely, capturing candid portraits, or debating films over cold brew.',
    interests: ['Film Photography', 'Cinema', 'Specialty Coffee', 'Heritage Walks', 'Cycling'],
    languages: ['English', 'Hindi', 'Punjabi'],
    photos: ['/images/companion-m3.jpg', '/images/hero-main.jpg'],
    prices: { 'coffee-dates': 399, 'movie-nights': 549, 'city-exploring': 699, 'content-creation': 899, 'dinner': 749, 'video-call': 249 },
    popularity: 96,
  },
  {
    email: 'kabir.demo@plusone.in',
    phone: '+919800000108',
    name: 'Kabir Mehta',
    displayName: 'Kabir M.',
    dob: '1999-08-30',
    age: 27,
    gender: 'male',
    citySlug: 'mumbai',
    headline: 'Bookstore browser, stand-up comedy fan & event plus-one',
    bio: 'Product designer in Mumbai who enjoys quiet Sunday bookstores, comedy shows, Bandra cafes, and polite conversation at weddings or networking events.',
    interests: ['Books', 'Stand-up Comedy', 'Design', 'Coffee', 'Weddings & Events'],
    languages: ['English', 'Hindi', 'Gujarati'],
    photos: ['/images/companion-m4.jpg'],
    prices: { 'coffee-dates': 449, 'movie-nights': 599, 'dinner': 849, 'wedding-events': 1399, 'clubbing': 949, 'video-call': 249 },
    popularity: 93,
  },
  {
    email: 'rohan.demo@plusone.in',
    phone: '+919800000109',
    name: 'Rohan Kulkarni',
    displayName: 'Rohan K.',
    dob: '2000-12-05',
    age: 26,
    gender: 'male',
    citySlug: 'bangalore',
    headline: 'Indiranagar cafe regular, indie music & weekend trivia host',
    bio: 'Tech consultant who loves Cubbon Park morning walks, board game cafes, concerts, and welcoming newcomers to Bangalore.',
    interests: ['Board Games', 'Indie Music', 'Filter Coffee', 'Running', 'Trivia'],
    languages: ['English', 'Hindi', 'Kannada'],
    photos: ['/images/companion-m4.jpg', '/images/companion-m3.jpg'],
    prices: { 'coffee-dates': 399, 'movie-nights': 549, 'city-exploring': 649, 'dinner': 799, 'clubbing': 899 },
    popularity: 91,
  },
  {
    email: 'vihaan.demo@plusone.in',
    phone: '+919800000110',
    name: 'Vihaan Saxena',
    displayName: 'Vihaan S.',
    dob: '2001-06-19',
    age: 25,
    gender: 'male',
    citySlug: 'bhopal',
    headline: 'Guitarist, heritage explorer & reliable social companion',
    bio: 'Music teacher and travel buff in Bhopal. Always happy to join for coffee, movies, or helping out with content shoots.',
    interests: ['Acoustic Guitar', 'Road Trips', 'Cinema', 'Photography', 'Coffee'],
    languages: ['Hindi', 'English'],
    photos: ['/images/companion-m3.jpg'],
    prices: { 'coffee-dates': 349, 'movie-nights': 499, 'shopping': 449, 'city-exploring': 599, 'content-creation': 749 },
    popularity: 85,
  },
];

const FAQS = [
  {
    question: 'Is Find Me a dating or escort platform?',
    answer: 'No. Find Me is strictly a platonic social companionship platform for adults aged 18 and above. Dating, escort services, solicitation, or physical intimacy of any kind are strictly prohibited and result in permanent account termination.',
    category: 'Safety & Policy',
    sort_order: 1,
  },
  {
    question: 'How does companion verification work?',
    answer: 'Every real partner who applies must submit a government-issued photo ID and a live verification selfie confirming they are 18+. Profiles remain unpublished until reviewed and approved by our Trust & Safety admin team. Sample preview profiles marked "Demo Profile" are strictly for platform demonstration.',
    category: 'Verification',
    sort_order: 2,
  },
  {
    question: 'Where do meetings take place?',
    answer: 'All in-person activities must take place in mutually agreed public locations such as cafes, malls, multiplexes, restaurants, parks, or formal event venues. Private residences or isolated locations are discouraged and prohibited under safety rules.',
    category: 'Safety & Policy',
    sort_order: 3,
  },
  {
    question: 'How does pricing and Razorpay payment work?',
    answer: 'Companions set their own transparent rates per activity. When Razorpay checkout is enabled by the platform, booking payments and membership plans are verified cryptographically through Razorpay before confirmation. Platform service fees are clearly broken down before you submit a request.',
    category: 'Pricing & Payments',
    sort_order: 4,
  },
  {
    question: 'When can I chat with a companion?',
    answer: 'To protect privacy and prevent spam, in-app real-time chat unlocks automatically as soon as the companion accepts your booking request. You can also report or block any user at any time.',
    category: 'Booking & Chat',
    sort_order: 5,
  },
  {
    question: 'How can I earn money as a Companion Partner?',
    answer: 'Click "Become a Partner", submit your profile details, photos, ID & selfie verification, and choose the activities and pricing you want to offer. Once our admin team verifies you are 18+, your profile goes live and you choose which booking requests to accept.',
    category: 'Partners',
    sort_order: 6,
  },
];

export async function seedDatabase() {
  await initSchema();

  const passwordHash = await bcrypt.hash('Demo@1234', 10);
  const adminHash = await bcrypt.hash('Admin@1234', 10);

  // 1. Admin & sample Customer accounts
  await pool.query(
    `INSERT INTO users (name, email, phone, password_hash, role, is_email_verified, is_phone_verified, city, bio)
     VALUES
       ('PlusOne Admin', 'admin@plusone.in', '+919999999999', $1, 'admin', TRUE, TRUE, 'New Delhi', 'Platform Trust, Safety & Operations Administrator'),
       ('Siddharth Rao', 'customer@plusone.in', '+919811111111', $2, 'customer', TRUE, TRUE, 'New Delhi', 'Coffee lover, cinema enthusiast, new to Delhi NCR.')
     ON CONFLICT (email) DO NOTHING`,
    [adminHash, passwordHash]
  );

  // 2. Cities
  for (const c of CITIES) {
    await pool.query(
      `INSERT INTO cities (name, slug, state, tagline, popular_spots, sort_order)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)
       ON CONFLICT (slug) DO UPDATE SET
         name = EXCLUDED.name,
         state = EXCLUDED.state,
         tagline = EXCLUDED.tagline,
         popular_spots = EXCLUDED.popular_spots,
         sort_order = EXCLUDED.sort_order`,
      [c.name, c.slug, c.state, c.tagline, JSON.stringify(c.spots), c.order]
    );
  }

  // 3. Activities
  for (const a of ACTIVITIES) {
    await pool.query(
      `INSERT INTO activities (name, slug, icon, description, default_min_price, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (slug) DO UPDATE SET
         name = EXCLUDED.name,
         icon = EXCLUDED.icon,
         description = EXCLUDED.description,
         default_min_price = EXCLUDED.default_min_price,
         sort_order = EXCLUDED.sort_order`,
      [a.name, a.slug, a.icon, a.description, a.minPrice, a.order]
    );
  }

  // 4. Mandatory 5 Subscription Plans
  await pool.query(
    `UPDATE membership_plans SET is_active = FALSE WHERE slug IN ('annual-pass', 'quarterly-pass')`
  );
  for (const p of DEFAULT_SUBSCRIPTION_PLANS) {
    await pool.query(
      `INSERT INTO membership_plans (name, slug, price_inr, duration_days, description, features, is_active)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, TRUE)
       ON CONFLICT (slug) DO UPDATE SET
         name = EXCLUDED.name,
         price_inr = EXCLUDED.price_inr,
         duration_days = EXCLUDED.duration_days,
         description = EXCLUDED.description,
         features = EXCLUDED.features,
         is_active = TRUE`,
      [p.name, p.slug, p.price_inr, p.duration_days, p.description, JSON.stringify(p.features)]
    );
  }

  // 5. Platform settings
  await pool.query(
    `INSERT INTO platform_settings (key, value)
     VALUES
       ('pricing', '{"platform_fee_percent": 10, "platform_fee_fixed_inr": 29, "membership_required_for_booking": false, "currency": "INR"}'::jsonb),
       ('safety', '{"min_age": 18, "require_public_venue": true, "notice": "Strictly 18+ platonic social companionship only. Dating, escorting, and physical intimacy are prohibited."}'::jsonb)
     ON CONFLICT (key) DO NOTHING`
  );

  // 6. FAQs
  const { rows: faqCount } = await pool.query('SELECT COUNT(*)::int AS c FROM faqs');
  if (faqCount[0].c === 0) {
    for (const f of FAQS) {
      await pool.query(
        'INSERT INTO faqs (question, answer, category, sort_order) VALUES ($1, $2, $3, $4)',
        [f.question, f.answer, f.category, f.sort_order]
      );
    }
  }

  // Lookup maps
  const { rows: cityRows } = await pool.query('SELECT id, slug FROM cities');
  const cityMap = Object.fromEntries(cityRows.map((r) => [r.slug, r.id]));
  const { rows: actRows } = await pool.query('SELECT id, slug FROM activities');
  const actMap = Object.fromEntries(actRows.map((r) => [r.slug, r.id]));

  // 7. Demo companion profiles (strictly marked is_demo = TRUE, is_verified = FALSE so no fake verification badge!)
  for (const d of DEMO_COMPANIONS) {
    const userRes = await pool.query(
      `INSERT INTO users (name, email, phone, password_hash, role, is_email_verified, is_phone_verified, avatar_url, city, bio)
       VALUES ($1, $2, $3, $4, 'companion', TRUE, TRUE, $5, $6, $7)
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, avatar_url = EXCLUDED.avatar_url
       RETURNING id`,
      [d.name, d.email, d.phone, passwordHash, d.photos[0], d.citySlug, d.bio]
    );
    const userId = userRes.rows[0].id;
    const minPrice = Math.min(...Object.values(d.prices));
    const schedule = {
      Mon: ['11:00', '16:00', '19:00'],
      Tue: ['11:00', '16:00', '19:00'],
      Wed: ['12:00', '17:00', '19:30'],
      Thu: ['11:00', '16:00', '19:00'],
      Fri: ['14:00', '18:00', '20:30'],
      Sat: ['11:00', '15:00', '18:30', '20:30'],
      Sun: ['11:00', '15:00', '18:00'],
    };

    const compRes = await pool.query(
      `INSERT INTO companion_profiles
        (user_id, display_name, dob, age, gender, city_id, headline, bio, interests, languages, photos, approval_status, is_verified, is_demo, is_available, availability_schedule, starting_price, popularity_score)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11::jsonb, 'approved', FALSE, TRUE, TRUE, $12::jsonb, $13, $14)
       ON CONFLICT (user_id) DO UPDATE SET
         display_name = EXCLUDED.display_name,
         photos = EXCLUDED.photos,
         starting_price = EXCLUDED.starting_price
       RETURNING id`,
      [
        userId,
        d.displayName,
        d.dob,
        d.age,
        d.gender,
        cityMap[d.citySlug] || null,
        d.headline,
        d.bio,
        JSON.stringify(d.interests),
        JSON.stringify(d.languages),
        JSON.stringify(d.photos),
        JSON.stringify(schedule),
        minPrice,
        d.popularity,
      ]
    );
    const compId = compRes.rows[0].id;

    for (const [actSlug, price] of Object.entries(d.prices)) {
      const actId = actMap[actSlug];
      if (!actId) continue;
      await pool.query(
        `INSERT INTO companion_activities (companion_id, activity_id, price_inr, duration_label)
         VALUES ($1, $2, $3, '2 Hours')
         ON CONFLICT (companion_id, activity_id) DO UPDATE SET price_inr = EXCLUDED.price_inr`,
        [compId, actId, price]
      );
    }
  }

  console.log('Seed data ready (Admin: admin@plusone.in / Admin@1234, Customer: customer@plusone.in / Demo@1234).');
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
