import { useEffect, useState, useCallback } from 'react';
import { useParams, useSearchParams, Link, useLocation, useNavigate } from 'react-router-dom';
import { Filter, MapPin, RotateCcw, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import CompanionCard from '../components/CompanionCard';
import BookingModal from '../components/BookingModal';
import PaywallModal from '../components/PaywallModal';

export default function ListingPage({ defaultGender = '' }) {
  const { slug: cityParam } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, hasActiveSubscription } = useAuth();

  const [companions, setCompanions] = useState([]);
  const [cities, setCities] = useState([]);
  const [activities, setActivities] = useState([]);
  const [cityInfo, setCityInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const [bookingCompanion, setBookingCompanion] = useState(null);
  const [paywallCompanion, setPaywallCompanion] = useState(null);

  const [filters, setFilters] = useState({
    gender: defaultGender || searchParams.get('gender') || '',
    city: cityParam || searchParams.get('city') || '',
    activity: searchParams.get('activity') || '',
    minAge: searchParams.get('minAge') || '18',
    maxAge: searchParams.get('maxAge') || '',
    minPrice: searchParams.get('minPrice') || '',
    maxPrice: searchParams.get('maxPrice') || '',
    interest: searchParams.get('interest') || '',
    available: searchParams.get('available') || '',
    verified: searchParams.get('verified') || '',
    search: searchParams.get('search') || '',
    sort: searchParams.get('sort') || 'popular',
  });

  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      gender: defaultGender || searchParams.get('gender') || '',
      city: cityParam || searchParams.get('city') || '',
      activity: searchParams.get('activity') || prev.activity,
    }));
  }, [defaultGender, cityParam]);

  useEffect(() => {
    Promise.all([apiRequest('/public/cities'), apiRequest('/public/activities')])
      .then(([cRes, aRes]) => {
        setCities(cRes.cities || []);
        setActivities(aRes.activities || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (cityParam) {
      apiRequest(`/public/cities/${cityParam}`)
        .then((d) => setCityInfo(d.city))
        .catch(() => setCityInfo(null));
    } else {
      setCityInfo(null);
    }
  }, [cityParam]);

  const loadCompanions = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) qs.set(k, v);
      });
      const data = await apiRequest(`/companions?${qs.toString()}`);
      setCompanions(data.companions || []);
    } catch {
      setCompanions([]);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadCompanions();
  }, [loadCompanions]);

  const handleToggleFav = async (companionId) => {
    if (!user) return;
    try {
      const res = await apiRequest(`/social/favourites/${companionId}`, { method: 'POST' });
      setCompanions((prev) =>
        prev.map((c) => (c.id === companionId ? { ...c, is_favourited: res.favourited } : c))
      );
    } catch {
      // ignore
    }
  };

  const resetFilters = () => {
    setFilters({
      gender: defaultGender || '',
      city: cityParam || '',
      activity: '',
      minAge: '18',
      maxAge: '',
      minPrice: '',
      maxPrice: '',
      interest: '',
      available: '',
      verified: '',
      search: '',
      sort: 'popular',
    });
    setSearchParams({});
  };

  const pageTitle = cityInfo
    ? `Social Companions in ${cityInfo.name}`
    : defaultGender === 'female'
    ? 'Rent a Girlfriend — Female Companions'
    : defaultGender === 'male'
    ? 'Rent a Boyfriend — Male Companions'
    : 'Explore Verified Companions Across India';

  const minStartingPrice = companions.length
    ? Math.min(...companions.map((c) => Number(c.starting_price || 349)))
    : 349;

  return (
    <div className="min-h-screen bg-[#0b050a] text-white pb-16">
      {/* Image-1 Style Dark Velvet Header Banner with 3D Stat Cards */}
      <div className="spotlight-plum border-b border-white/10 py-10 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div className="text-xs font-medium text-slate-400">
                <Link to="/" className="hover:text-pink-400">Home</Link> ›{' '}
                <span>{cityInfo ? cityInfo.name : defaultGender === 'male' ? 'Rent a Boyfriend' : 'Companions'}</span>
              </div>
              <h1 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold text-white">
                {pageTitle}
              </h1>
              <p className="mt-1.5 text-sm sm:text-base font-semibold text-pink-400">
                {cityInfo
                  ? cityInfo.tagline
                  : 'Verified 18+ social companionship — coffee, movies, shopping, events & city walks.'}
              </p>
              {cityInfo?.popular_spots && (
                <p className="mt-2 text-xs text-slate-300">
                  Popular public spots:{' '}
                  <span className="text-white font-medium">{cityInfo.popular_spots.join(' • ')}</span>
                </p>
              )}

              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  to="/rent-a-girlfriend"
                  className="rounded-full btn-3d-pink px-5 py-2.5 text-xs font-bold text-white"
                >
                  Find a Girlfriend
                </Link>
                <Link
                  to="/rent-a-boyfriend"
                  className="rounded-full border border-pink-400/40 bg-white/5 px-5 py-2.5 text-xs font-bold text-white hover:bg-pink-500/15"
                >
                  Find a Boyfriend
                </Link>
              </div>
            </div>

            {/* Quick City Chips */}
            <div className="flex flex-wrap gap-2">
              {['new-delhi', 'mumbai', 'bhopal', 'indore'].map((slug) => (
                <Link
                  key={slug}
                  to={`/city/${slug}`}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-all ${
                    cityParam === slug
                      ? 'border-pink-400 btn-3d-pink text-white'
                      : 'border-white/15 bg-white/5 text-slate-200 hover:border-pink-400/50'
                  }`}
                >
                  <MapPin className="inline h-3 w-3 mr-1" />
                  {slug.replace('-', ' ').replace(/\b\w/g, (l) => l.toUpperCase())}
                </Link>
              ))}
            </div>
          </div>

          {/* 3 Glowing 3D Stat Cards (Matching Reference Screenshot 1) */}
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl glass-card-dark p-5 card-3d">
              <p className="text-xs text-slate-400">Companions available</p>
              <p className="mt-1 font-display text-3xl font-extrabold text-pink-400">{companions.length}</p>
            </div>
            <div className="rounded-2xl glass-card-dark p-5 card-3d">
              <p className="text-xs text-slate-400">Starting price</p>
              <p className="mt-1 font-display text-3xl font-extrabold text-pink-400">₹{minStartingPrice}</p>
            </div>
            <div className="rounded-2xl glass-card-dark p-5 card-3d">
              <p className="text-xs text-slate-400">Membership pass</p>
              <p className="mt-1 font-display text-3xl font-extrabold text-pink-400">From ₹99</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Mobile Filter Toggle */}
          <button
            type="button"
            onClick={() => setShowFiltersMobile(!showFiltersMobile)}
            className="lg:hidden flex items-center justify-center gap-2 rounded-2xl glass-card-dark px-4 py-2.5 text-sm font-semibold text-white"
          >
            <SlidersHorizontal className="h-4 w-4 text-pink-400" />
            {showFiltersMobile ? 'Hide Filters' : 'Show Filters'}
          </button>

          {/* Sidebar Filters */}
          <aside className={`lg:w-72 shrink-0 ${showFiltersMobile ? 'block' : 'hidden lg:block'}`}>
            <div className="sticky top-24 rounded-3xl glass-card-dark p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
                  <Filter className="h-4 w-4 text-pink-400" /> Filters
                </h2>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-pink-400 hover:underline"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Search Name or Bio</label>
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={filters.search}
                    onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                    placeholder="Coffee, photography..."
                    className="w-full rounded-xl border border-white/15 bg-[#1a0b17] pl-9 pr-3 py-2 text-sm text-white placeholder-slate-400 focus:border-pink-400 focus:outline-none"
                  />
                </div>
              </div>

              {!defaultGender && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Gender</label>
                  <select
                    value={filters.gender}
                    onChange={(e) => setFilters({ ...filters, gender: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#1a0b17] px-3 py-2 text-sm text-white focus:border-pink-400 focus:outline-none"
                  >
                    <option value="">All Companions</option>
                    <option value="female">Female (Girlfriend)</option>
                    <option value="male">Male (Boyfriend)</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">City</label>
                <select
                  value={filters.city}
                  onChange={(e) => setFilters({ ...filters, city: e.target.value })}
                  className="w-full rounded-xl border border-white/15 bg-[#1a0b17] px-3 py-2 text-sm text-white focus:border-pink-400 focus:outline-none"
                >
                  <option value="">All Cities</option>
                  {cities.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Activity</label>
                <select
                  value={filters.activity}
                  onChange={(e) => setFilters({ ...filters, activity: e.target.value })}
                  className="w-full rounded-xl border border-white/15 bg-[#1a0b17] px-3 py-2 text-sm text-white focus:border-pink-400 focus:outline-none"
                >
                  <option value="">Any Activity</option>
                  {activities.map((a) => (
                    <option key={a.id} value={a.slug}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Min Age (18+)</label>
                  <input
                    type="number"
                    min="18"
                    value={filters.minAge}
                    onChange={(e) => setFilters({ ...filters, minAge: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#1a0b17] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Max Age</label>
                  <input
                    type="number"
                    min="18"
                    placeholder="45"
                    value={filters.maxAge}
                    onChange={(e) => setFilters({ ...filters, maxAge: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#1a0b17] px-3 py-2 text-sm text-white placeholder-slate-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Min Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="199"
                    value={filters.minPrice}
                    onChange={(e) => setFilters({ ...filters, minPrice: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#1a0b17] px-3 py-2 text-sm text-white placeholder-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Max Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="2000"
                    value={filters.maxPrice}
                    onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#1a0b17] px-3 py-2 text-sm text-white placeholder-slate-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Interest Keyword</label>
                <input
                  type="text"
                  placeholder="e.g. Cinema, Coffee, Art"
                  value={filters.interest}
                  onChange={(e) => setFilters({ ...filters, interest: e.target.value })}
                  className="w-full rounded-xl border border-white/15 bg-[#1a0b17] px-3 py-2 text-sm text-white placeholder-slate-500"
                />
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filters.available === 'true'}
                    onChange={(e) => setFilters({ ...filters, available: e.target.checked ? 'true' : '' })}
                    className="rounded border-white/30 text-pink-500"
                  />
                  Available for Bookings
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filters.verified === 'true'}
                    onChange={(e) => setFilters({ ...filters, verified: e.target.checked ? 'true' : '' })}
                    className="rounded border-white/30 text-pink-500"
                  />
                  ID Verified Real Partners Only
                </label>
              </div>
            </div>
          </aside>

          {/* Main Results */}
          <main className="flex-1">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-medium text-slate-300">
                Showing <span className="font-bold text-white">{companions.length}</span> companion
                {companions.length === 1 ? '' : 's'}
              </p>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-400">Sort by:</span>
                <select
                  value={filters.sort}
                  onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
                  className="rounded-xl border border-white/15 bg-[#1a0b17] px-3 py-2 text-xs font-semibold text-white focus:border-pink-400 focus:outline-none"
                >
                  <option value="popular">Popular</option>
                  <option value="recent">Recently Joined</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-96 rounded-3xl bg-white/5 animate-pulse" />
                ))}
              </div>
            ) : companions.length === 0 ? (
              <div className="rounded-3xl glass-card-dark p-12 text-center">
                <Sparkles className="mx-auto h-8 w-8 text-pink-400" />
                <p className="mt-3 font-display text-lg font-bold text-white">No companions matched your filters</p>
                <p className="mt-1 text-sm text-slate-400">Try clearing some filters or browsing all cities.</p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-full btn-3d-pink px-6 py-2.5 text-xs font-bold text-white"
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {companions.map((comp) => (
                  <CompanionCard
                    key={comp.id}
                    companion={comp}
                    onBook={(c) => {
                      if (!user) {
                        navigate('/login', { state: { from: `${location.pathname}${location.search}` } });
                        return;
                      }
                      if (!['admin', 'companion'].includes(user.role) && !hasActiveSubscription) {
                        setPaywallCompanion(c);
                      } else {
                        setBookingCompanion(c);
                      }
                    }}
                    onToggleFav={user ? handleToggleFav : null}
                  />
                ))}
              </div>
            )}
          </main>
        </div>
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
