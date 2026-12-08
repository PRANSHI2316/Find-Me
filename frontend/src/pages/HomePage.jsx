import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  Coffee,
  Compass,
  Film,
  Heart,
  HeartHandshake,
  Lock,
  MapPin,
  MessageCircleHeart,
  Music,
  PhoneCall,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
  Utensils,
  Video,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import CompanionCard from '../components/CompanionCard';
import BookingModal from '../components/BookingModal';
import PaywallModal from '../components/PaywallModal';

const ICON_MAP = {
  Coffee,
  Film,
  ShoppingBag,
  Utensils,
  Music,
  Sparkles,
  Compass,
  Video,
  PhoneCall,
};

const ACTIVITY_STYLES = {
  'movie-nights': {
    emoji: '🎬',
    image: '/images/hero-movie.jpg',
    gradient: 'from-violet-600/75 via-fuchsia-900/70 to-[#110610]',
    glow: 'hover:shadow-fuchsia-500/30',
  },
  'coffee-dates': {
    emoji: '☕',
    image: '/images/hero-main.jpg',
    gradient: 'from-amber-600/70 via-rose-900/75 to-[#110610]',
    glow: 'hover:shadow-amber-500/30',
  },
  shopping: {
    emoji: '🛍️',
    image: '/images/companion-f2.jpg',
    gradient: 'from-pink-600/75 via-rose-900/70 to-[#110610]',
    glow: 'hover:shadow-pink-500/30',
  },
  dinner: {
    emoji: '🍽️',
    image: '/images/companion-f1.jpg',
    gradient: 'from-orange-600/70 via-red-950/75 to-[#110610]',
    glow: 'hover:shadow-orange-500/30',
  },
  clubbing: {
    emoji: '🪩',
    image: '/images/companion-m4.jpg',
    gradient: 'from-indigo-600/75 via-purple-950/75 to-[#110610]',
    glow: 'hover:shadow-indigo-500/30',
  },
  'wedding-events': {
    emoji: '✨',
    image: '/images/companion-f2.jpg',
    gradient: 'from-rose-500/75 via-pink-950/75 to-[#110610]',
    glow: 'hover:shadow-rose-500/30',
  },
  'city-exploring': {
    emoji: '🧭',
    image: '/images/companion-m3.jpg',
    gradient: 'from-teal-600/70 via-emerald-950/75 to-[#110610]',
    glow: 'hover:shadow-emerald-500/30',
  },
  'content-creation': {
    emoji: '📸',
    image: '/images/hero-main.jpg',
    gradient: 'from-sky-600/70 via-fuchsia-950/75 to-[#110610]',
    glow: 'hover:shadow-sky-500/30',
  },
};

const FLOATING_BUBBLES = [
  { emoji: '🎬', text: 'Wanna go on a movie night with someone?', slug: 'movie-nights', pos: 'top-2 left-2 sm:left-6', anim: 'animate-float-slow' },
  { emoji: '📸', text: 'Need a co-star for your Reel / YouTube shoot?', slug: 'content-creation', pos: 'top-16 right-0 sm:right-2', anim: 'animate-float-reverse' },
  { emoji: '✨', text: 'Need a poised plus-one for an event or party?', slug: 'wedding-events', pos: 'top-44 left-0 sm:left-4', anim: 'animate-float-reverse' },
  { emoji: '☕', text: 'Looking for someone for coffee?', slug: 'coffee-dates', pos: 'bottom-20 right-0 sm:right-4', anim: 'animate-float-slow' },
  { emoji: '🛍️', text: 'Need a shopping partner today?', slug: 'shopping', pos: 'bottom-2 left-6 sm:left-14', anim: 'animate-float-slow' },
];

const STORIES = [
  {
    name: 'Rohan M., New Delhi',
    scenario: 'New to Delhi NCR • Coffee & Museum Walk',
    quote:
      'Just moved from Pune for a consulting role and didn’t know anyone yet. Booked an afternoon coffee and Lodhi Garden walk—super respectful, fun conversation, and zero awkwardness.',
  },
  {
    name: 'Shreya K., Mumbai',
    scenario: 'Wedding Plus-One • Formal Reception',
    quote:
      'Had a college friend’s wedding in South Mumbai and didn’t want to attend solo. Having a polite, well-spoken plus-one made the evening genuinely enjoyable.',
  },
  {
    name: 'Arjun T., Bangalore',
    scenario: 'Content Collaboration • Reels Shoot',
    quote:
      'Needed a confident co-creator for two café review Reels in Indiranagar. Everything was transparent—clear rate card, punctual, and completely professional.',
  },
];

export default function HomePage() {
  const { user, hasActiveSubscription } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState({
    cities: [],
    activities: [],
    featuredCompanions: [],
    faqs: [],
  });
  const [gender, setGender] = useState('female');
  const [city, setCity] = useState('new-delhi');
  const [activity, setActivity] = useState('');
  const [openFaq, setOpenFaq] = useState(0);
  const [bookingCompanion, setBookingCompanion] = useState(null);
  const [paywallCompanion, setPaywallCompanion] = useState(null);
  const [quickPopupOpen, setQuickPopupOpen] = useState(false);

  useEffect(() => {
    apiRequest('/public/home')
      .then((res) => setData(res))
      .catch(() => {});
  }, []);

  const handleHeroSearch = (e) => {
    e.preventDefault();
    const base = gender === 'male' ? '/rent-a-boyfriend' : '/rent-a-girlfriend';
    const params = new URLSearchParams();
    if (city) params.set('city', city);
    if (activity) params.set('activity', activity);
    navigate(`${base}?${params.toString()}`);
  };

  return (
    <div className="bg-[#0b050a] text-white">
      {/* 1. 3D VELVET PLUM & NEON ROSE HERO */}
      <section className="relative overflow-hidden spotlight-plum pt-10 pb-20 lg:pt-16 lg:pb-24">
        {/* Ambient Decorative Hearts */}
        <Heart className="hidden md:block absolute left-10 bottom-24 h-5 w-5 text-pink-500/25 animate-float-slow" />
        <Sparkles className="hidden md:block absolute right-1/3 top-12 h-5 w-5 text-fuchsia-400/25 animate-float-reverse" />

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
            {/* Left Copy + CTAs + Search Dock */}
            <div className="lg:col-span-6 relative z-10">
              <div className="inline-flex items-center gap-2 rounded-full border border-pink-400/30 bg-pink-500/10 px-4 py-1.5 text-xs font-semibold text-pink-200 backdrop-blur-md">
                <ShieldCheck className="h-4 w-4 text-pink-400" />
                18+ • Social Companionship • Not a Dating Site
              </div>

              <p className="mt-5 text-sm sm:text-base font-medium text-pink-300/90">
                Hire a verified companion in India for movies, coffee, dinner & events
              </p>

              <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.06]">
                Never Experience a{' '}
                <span className="bg-gradient-to-r from-pink-400 via-rose-400 to-fuchsia-400 bg-clip-text text-transparent">
                  Moment Alone.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base sm:text-lg text-slate-300 leading-relaxed">
                Discover verified companions for coffee, movies, shopping, parties, events and memorable experiences across India.
              </p>

              {/* Glossy 3D Hero Action Pills */}
              <div className="mt-7 flex flex-wrap items-center gap-3.5">
                <Link
                  to="/explore"
                  className="rounded-full btn-3d-pink px-7 py-3.5 text-sm font-bold text-white"
                >
                  Find a Partner
                </Link>
                <Link
                  to="/become-a-partner"
                  className="rounded-full border border-pink-400/40 bg-white/5 px-7 py-3.5 text-sm font-bold text-white hover:bg-pink-500/15 transition-colors"
                >
                  Become a Partner
                </Link>
              </div>

              {/* 3D Floating Search Dock */}
              <form
                onSubmit={handleHeroSearch}
                className="mt-8 rounded-3xl glass-card-dark p-3.5 sm:p-4 shadow-2xl"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <label className="block px-2 text-[10px] font-bold uppercase tracking-wider text-pink-300/80">
                      I am looking for
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="mt-1 w-full rounded-2xl border border-white/10 bg-[#1c0c19] px-3 py-2.5 text-xs sm:text-sm font-semibold text-white focus:border-pink-400 focus:outline-none"
                    >
                      <option value="female">Girlfriend (Female)</option>
                      <option value="male">Boyfriend (Male)</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block px-2 text-[10px] font-bold uppercase tracking-wider text-pink-300/80">
                      Select City
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1 w-full rounded-2xl border border-white/10 bg-[#1c0c19] px-3 py-2.5 text-xs sm:text-sm font-semibold text-white focus:border-pink-400 focus:outline-none"
                    >
                      <option value="">All Cities</option>
                      {data.cities.map((c) => (
                        <option key={c.id} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block px-2 text-[10px] font-bold uppercase tracking-wider text-pink-300/80">
                      Activity
                    </label>
                    <select
                      value={activity}
                      onChange={(e) => setActivity(e.target.value)}
                      className="mt-1 w-full rounded-2xl border border-white/10 bg-[#1c0c19] px-3 py-2.5 text-xs sm:text-sm font-semibold text-white focus:border-pink-400 focus:outline-none"
                    >
                      <option value="">Any Activity</option>
                      {data.activities.map((a) => (
                        <option key={a.id} value={a.slug}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2 flex items-end">
                    <button
                      type="submit"
                      className="flex w-full items-center justify-center gap-1.5 rounded-2xl btn-3d-pink px-4 py-2.5 text-sm font-bold text-white"
                    >
                      <Search className="h-4 w-4" />
                      <span>Go</span>
                    </button>
                  </div>
                </div>
              </form>

              <div className="mt-5 flex flex-wrap items-center gap-5 text-xs font-medium text-slate-300">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" /> 18+ Govt ID & Selfie Screened
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Public Venue Meetups Only
                </span>
              </div>
            </div>

            {/* Right: 3D Glowing Orbs + Floating Glass Prompt Popups (Inspired by Ref Screenshots) */}
            <div className="lg:col-span-6 relative h-[430px] sm:h-[470px] flex items-center justify-center">
              {/* 3D Layered Orbs */}
              <div className="relative h-72 w-72 sm:h-80 sm:w-80">
                <div className="absolute right-0 top-4 h-56 w-56 sm:h-64 sm:w-64 rounded-full bg-gradient-to-br from-pink-500 via-rose-500 to-fuchsia-600 shadow-[0_0_90px_rgba(236,72,153,0.65)]" />
                <div className="absolute left-12 top-10 h-16 w-16 rounded-full bg-gradient-to-br from-pink-100 to-rose-200 shadow-lg opacity-95" />
                <div className="absolute bottom-2 left-2 h-40 w-40 sm:h-48 sm:w-48 rounded-full bg-gradient-to-tr from-pink-200/95 via-rose-200/90 to-white/95 shadow-[0_20px_50px_rgba(244,114,182,0.4)] backdrop-blur-md" />
              </div>

              {/* Floating 3D Interactive Glass Cards */}
              {FLOATING_BUBBLES.map((b) => (
                <Link
                  key={b.slug}
                  to={`/explore?activity=${b.slug}`}
                  className={`absolute ${b.pos} ${b.anim} max-w-[205px] sm:max-w-[235px] rounded-2xl glass-card-dark px-4 py-3 text-xs font-medium text-white shadow-2xl hover:border-pink-400/60 hover:scale-105 transition-all`}
                >
                  <span className="mr-1.5">{b.emoji}</span>
                  {b.text}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. ATMOSPHERIC SPOTLIGHT DIVIDER */}
      <section className="relative py-16 sm:py-20 text-center border-y border-white/5 bg-[radial-gradient(circle_at_center,rgba(236,72,153,0.22)_0%,rgba(17,6,15,0.96)_58%,#0b050a_100%)]">
        <div className="mx-auto max-w-3xl px-4">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-pink-300/80">
            Every booking starts with one thing
          </p>
          <h2 className="mt-3 font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
            Finding the right person
            <span className="block bg-gradient-to-r from-slate-200 via-pink-200 to-slate-400 bg-clip-text text-transparent">
              for the moment.
            </span>
          </h2>
        </div>
      </section>

      {/* 3. POPULAR ACTIVITIES — COLORFUL 3D IMAGE CARDS */}
      <section className="py-16 lg:py-20 bg-[#0d050c]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-pink-400">
                What are you looking for?
              </span>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-white">
                Pick the moment, we'll find the company.
              </h2>
            </div>
            <Link
              to="/explore"
              className="inline-flex items-center gap-1.5 rounded-full border border-pink-400/30 bg-pink-500/10 px-4 py-2 text-xs font-bold text-pink-300 hover:bg-pink-500/20"
            >
              Explore all activities <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {data.activities.slice(0, 8).map((act) => {
              const st = ACTIVITY_STYLES[act.slug] || {
                emoji: '✨',
                image: '/images/hero-main.jpg',
                gradient: 'from-pink-600/75 via-purple-950/75 to-[#110610]',
                glow: 'hover:shadow-pink-500/30',
              };
              const Icon = ICON_MAP[act.icon] || Sparkles;
              return (
                <Link
                  key={act.id}
                  to={`/explore?activity=${act.slug}`}
                  className={`group relative h-72 overflow-hidden rounded-3xl border border-white/10 card-3d ${st.glow}`}
                >
                  <img
                    src={st.image}
                    alt={act.name}
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
                  />
                  <div className={`absolute inset-0 bg-gradient-to-b ${st.gradient}`} />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />

                  <div className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-2xl bg-black/50 backdrop-blur-md border border-white/15 text-pink-300">
                    <Icon className="h-5 w-5" />
                  </div>

                  <div className="absolute bottom-0 left-0 right-0 p-5">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{st.emoji}</span>
                      <h3 className="font-display text-lg font-extrabold text-white">{act.name}</h3>
                    </div>
                    <p className="mt-1 text-xs text-slate-200/90 line-clamp-2">{act.description}</p>
                    <span className="mt-3 inline-block rounded-full bg-pink-500/20 border border-pink-400/35 px-3 py-1 text-[11px] font-bold text-pink-200">
                      From ₹{act.default_min_price}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. FEATURED COMPANIONS — 3D CARDS */}
      <section className="py-16 lg:py-20 bg-gradient-to-b from-[#0d050c] via-[#150814] to-[#0b050a]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-pink-400">
                Sample & Verified Directory
              </span>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-white">
                Featured Companions
              </h2>
              <p className="mt-2 text-sm text-slate-300">
                Sample preview profiles are transparently labeled <span className="font-semibold text-amber-300">Demo Profile</span>. Real partners earn <span className="font-semibold text-emerald-400">ID Verified</span> badges after admin screening.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                to="/rent-a-girlfriend"
                className="rounded-full border border-pink-400/40 bg-pink-500/10 px-4 py-2 text-xs font-bold text-pink-200 hover:bg-pink-500/20"
              >
                Find a Girlfriend
              </Link>
              <Link
                to="/rent-a-boyfriend"
                className="rounded-full border border-violet-400/40 bg-violet-500/10 px-4 py-2 text-xs font-bold text-violet-200 hover:bg-violet-500/20"
              >
                Find a Boyfriend
              </Link>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {data.featuredCompanions.map((comp) => (
              <CompanionCard
                key={comp.id}
                companion={comp}
                onBook={(c) => {
                  if (!user) {
                    navigate('/login', { state: { from: '/' } });
                    return;
                  }
                  if (!['admin', 'companion'].includes(user.role) && !hasActiveSubscription) {
                    setPaywallCompanion(c);
                  } else {
                    setBookingCompanion(c);
                  }
                }}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 5. POPULAR CITIES */}
      <section className="py-16 border-t border-white/5 bg-[#0b050a]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-pink-400">Pan-India Presence</span>
            <h2 className="mt-1 font-display text-3xl font-extrabold text-white">Explore Popular Cities</h2>
            <p className="mt-2 text-sm text-slate-300">
              Find social companions at curated public cafes, malls, parks, and cultural hubs in your city.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
            {data.cities.map((c) => (
              <Link
                key={c.id}
                to={`/city/${c.slug}`}
                className="group rounded-2xl glass-card-dark p-4 card-3d"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-pink-400" />
                    <span className="font-display font-bold text-white group-hover:text-pink-300 transition-colors">
                      {c.name}
                    </span>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-pink-400 group-hover:translate-x-0.5 transition-all" />
                </div>
                <p className="mt-1.5 text-xs text-slate-400">{c.state}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 6. HOW IT WORKS */}
      <section className="py-16 lg:py-20 bg-[#120710] border-y border-white/5">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-widest text-pink-400">Simple & Transparent</span>
            <h2 className="mt-1 font-display text-3xl font-extrabold text-white">How Find Me Works</h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { step: '01', title: 'Create an account', desc: 'Register securely in under a minute with email and phone verification.' },
              { step: '02', title: 'Explore profiles', desc: 'Browse verified companions by city, age, interests, and transparent rates.' },
              { step: '03', title: 'Select an activity', desc: 'Pick coffee, movies, shopping, dinner, weddings, or city exploring.' },
              { step: '04', title: 'Send booking request', desc: 'Choose your date, time slot, and a safe public venue.' },
              { step: '05', title: 'Meet in public', desc: 'Chat unlocks upon acceptance so you can coordinate your public meetup.' },
            ].map((item) => (
              <div key={item.step} className="rounded-3xl glass-card-dark p-5 card-3d">
                <span className="font-display text-3xl font-extrabold bg-gradient-to-r from-pink-400 to-fuchsia-400 bg-clip-text text-transparent">
                  {item.step}
                </span>
                <h3 className="mt-2 font-display text-base font-bold text-white">{item.title}</h3>
                <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. WHY CHOOSE US & SAFETY */}
      <section className="py-16 bg-[#0b050a]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 items-center">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-pink-400">Safety First</span>
              <h2 className="mt-1 font-display text-3xl font-extrabold text-white">
                Why Choose Find Me?
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
                Built from the ground up for trust, privacy, and strictly platonic social experiences across India.
              </p>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { icon: BadgeCheck, title: 'ID & Selfie Screening', desc: 'Real partners remain hidden until admin review of Govt ID & live selfie.' },
                  { icon: Lock, title: 'Privacy Protection', desc: 'Phone numbers stay private; chat opens only after booking acceptance.' },
                  { icon: Users, title: 'Strict 18+ Policy', desc: 'Mandatory age verification and zero tolerance for dating or escorting.' },
                  { icon: HeartHandshake, title: 'Report & Block Controls', desc: 'Instant reporting, blocking, and dedicated Trust & Safety admin moderation.' },
                ].map((f) => (
                  <div key={f.title} className="rounded-2xl glass-card-dark p-4 card-3d">
                    <f.icon className="h-5 w-5 text-pink-400" />
                    <h3 className="mt-2.5 font-display text-sm font-bold text-white">{f.title}</h3>
                    <p className="mt-1 text-xs text-slate-300 leading-relaxed">{f.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl glass-card-dark p-8 border border-pink-500/25 shadow-[0_20px_60px_-15px_rgba(236,72,153,0.25)]">
              <div className="flex items-center gap-2 text-pink-400 font-bold text-xs uppercase tracking-wider">
                <ShieldCheck className="h-5 w-5" /> Community Safety Charter
              </div>
              <h3 className="mt-2 font-display text-2xl font-bold text-white">
                100% Platonic Social Companionship
              </h3>
              <ul className="mt-5 space-y-3 text-sm text-slate-300">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                  <span>All meetups must occur in mutually agreed public places (cafes, malls, cinemas, parks).</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                  <span>Physical intimacy, escort services, and illegal activities are strictly prohibited.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                  <span>Double-booking protection prevents overlapping time slot conflicts automatically.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                  <span>Verified Razorpay order signature checks ensure payment authenticity when enabled.</span>
                </li>
              </ul>
              <Link
                to="/safety"
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-pink-400 hover:text-pink-300"
              >
                Read full Safety Guidelines <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 8. TESTIMONIALS / USE CASES */}
      <section className="py-16 bg-[#120710] border-t border-white/5">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-widest text-pink-400">Real Use Cases</span>
            <h2 className="mt-1 font-display text-3xl font-extrabold text-white">How People Use Find Me</h2>
            <p className="mt-2 text-xs text-slate-400">Illustrative member scenarios showing everyday social companionship.</p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {STORIES.map((s) => (
              <div key={s.name} className="rounded-3xl glass-card-dark p-6 card-3d">
                <p className="text-xs font-semibold text-pink-400">{s.scenario}</p>
                <p className="mt-3 text-sm text-slate-200 leading-relaxed">“{s.quote}”</p>
                <p className="mt-4 font-display text-sm font-bold text-white">{s.name}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. FAQS */}
      <section className="py-16 bg-[#0b050a] border-t border-white/5">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-widest text-pink-400">Answers</span>
            <h2 className="mt-1 font-display text-3xl font-extrabold text-white">Frequently Asked Questions</h2>
          </div>

          <div className="mt-10 space-y-3">
            {data.faqs.map((f, idx) => (
              <div key={f.id} className="rounded-2xl glass-card-dark overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left font-display text-sm sm:text-base font-bold text-white"
                >
                  <span>{f.question}</span>
                  <ChevronDown
                    className={`h-5 w-5 text-pink-400 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`}
                  />
                </button>
                {openFaq === idx && (
                  <div className="border-t border-white/10 px-5 py-4 text-sm text-slate-300 leading-relaxed">
                    {f.answer}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 10. BECOME A COMPANION CTA */}
      <section className="py-16 bg-[#0b050a]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-r from-[#240a1d] via-[#310b26] to-[#1a0a24] border border-pink-500/30 p-8 sm:p-12 text-white shadow-[0_25px_70px_-15px_rgba(236,72,153,0.35)] flex flex-col lg:flex-row items-center justify-between gap-8">
            <div className="max-w-xl">
              <span className="inline-block rounded-full bg-pink-500/20 border border-pink-400/30 px-3 py-1 text-xs font-semibold text-pink-300">
                Earn Flexibly on Your Schedule
              </span>
              <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold">
                Earn Money by Becoming a Companion
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-200 leading-relaxed">
                Set your own prices per activity, choose the public meetups you enjoy, and accept only requests that match your availability.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                to="/become-a-partner"
                className="rounded-full btn-3d-pink px-7 py-3.5 text-sm font-bold text-white"
              >
                Become a Partner
              </Link>
              <Link
                to="/safety"
                className="rounded-full border border-white/20 px-7 py-3.5 text-sm font-bold text-white hover:bg-white/10 transition-colors"
              >
                Partner Safety Rules
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 3D Floating Quick-Connect Pill & Popup Widget */}
      <div className="fixed bottom-5 right-5 z-40">
        {quickPopupOpen && (
          <div className="mb-3 w-72 rounded-3xl glass-card-dark border border-pink-400/35 p-4 shadow-2xl animate-pop-3d">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-pink-300">Quick Concierge</span>
              <button
                type="button"
                onClick={() => setQuickPopupOpen(false)}
                className="rounded-full p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-200">
              Need company for coffee, a movie, or an event today?
            </p>
            <div className="mt-3 space-y-2">
              <Link
                to="/rent-a-girlfriend"
                onClick={() => setQuickPopupOpen(false)}
                className="block rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-pink-500/25"
              >
                💖 Find a Female Companion
              </Link>
              <Link
                to="/rent-a-boyfriend"
                onClick={() => setQuickPopupOpen(false)}
                className="block rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-pink-500/25"
              >
                ✨ Find a Male Companion
              </Link>
              <Link
                to="/become-a-partner"
                onClick={() => setQuickPopupOpen(false)}
                className="block rounded-xl btn-3d-pink px-3 py-2 text-center text-xs font-bold text-white"
              >
                Earn as a Partner
              </Link>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setQuickPopupOpen(!quickPopupOpen)}
          className="flex h-14 w-14 items-center justify-center rounded-full btn-3d-pink text-white hover:scale-105 transition-transform"
          aria-label="Quick Concierge"
        >
          <MessageCircleHeart className="h-6 w-6" />
        </button>
      </div>

      {bookingCompanion && (
        <BookingModal companion={bookingCompanion} onClose={() => setBookingCompanion(null)} />
      )}
      {paywallCompanion && (
        <PaywallModal
          title={`Subscribe to Book ${paywallCompanion.display_name}`}
          subtitle="Activate a pass starting at ₹99/day to send booking requests and chat with companions."
          onClose={() => setPaywallCompanion(null)}
          onSubscribed={() => {
            const target = paywallCompanion;
            setPaywallCompanion(null);
            setBookingCompanion(target);
          }}
        />
      )}
    </div>
  );
}
