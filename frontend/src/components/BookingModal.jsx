import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, Clock, Lock, MapPin, ShieldCheck, Sparkles, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

const TIME_SLOTS = ['10:00', '12:00', '14:00', '16:00', '18:00', '19:30', '20:30'];

export default function BookingModal({ companion, activities: initialActivities, onClose, onSuccess }) {
  const { user, hasActiveSubscription } = useAuth();
  const navigate = useNavigate();

  const [detail, setDetail] = useState(null);
  const [activityId, setActivityId] = useState('');
  const [bookingDate, setBookingDate] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [startTime, setStartTime] = useState('16:00');
  const [durationHours, setDurationHours] = useState(2);
  const [publicVenue, setPublicVenue] = useState('');
  const [notes, setNotes] = useState('');
  const [agreedSafety, setAgreedSafety] = useState(false);
  const [pricingCfg, setPricingCfg] = useState({ platform_fee_percent: 10, platform_fee_fixed_inr: 29 });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!companion?.id) return;
    Promise.all([
      apiRequest(`/companions/${companion.id}`),
      apiRequest('/public/home'),
    ])
      .then(([compData, homeData]) => {
        setDetail(compData);
        const acts = compData.activities || initialActivities || [];
        if (acts.length) setActivityId(String(acts[0].activity_id));
        if (homeData?.settings?.pricing) setPricingCfg(homeData.settings.pricing);
      })
      .catch(() => {});
  }, [companion?.id]);

  if (!companion) return null;

  const activities = detail?.activities || initialActivities || [];
  const bookedSlots = detail?.bookedSlots || [];
  const spots = Array.isArray(detail?.companion?.popular_spots) ? detail.companion.popular_spots : [];

  const selectedActivity = activities.find((a) => String(a.activity_id) === String(activityId));
  const activityPrice = selectedActivity ? Number(selectedActivity.price_inr) : Number(companion.starting_price || 499);
  const platformFee =
    Math.round((activityPrice * Number(pricingCfg.platform_fee_percent || 0)) / 100) +
    Number(pricingCfg.platform_fee_fixed_inr || 0);
  const totalAmount = activityPrice + platformFee;

  const isSlotBooked = (slot) =>
    bookedSlots.some((b) => b.booking_date === bookingDate && b.start_time === slot);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login', { state: { from: `/companion/${companion.id}` } });
      return;
    }
    if (!agreedSafety) {
      setError('Please confirm the 18+ platonic public-venue safety agreement.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/bookings', {
        method: 'POST',
        body: {
          companionId: companion.id,
          activityId: Number(activityId),
          bookingDate,
          startTime,
          durationHours: Number(durationHours),
          publicVenue,
          notes,
        },
      });
      if (onSuccess) onSuccess(res);
      onClose();
      navigate('/dashboard');
    } catch (err) {
      if (err.data?.code === 'SUBSCRIPTION_REQUIRED') {
        setError('Active subscription required before connecting with companions.');
      } else {
        setError(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const requiresSubscription = Boolean(
    user && !['admin', 'companion'].includes(user.role) && !hasActiveSubscription
  );

  if (requiresSubscription) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md overflow-y-auto">
        <div className="relative w-full max-w-md rounded-3xl glass-card-dark border border-pink-500/30 p-6 sm:p-7 shadow-[0_30px_90px_-15px_rgba(255,46,136,0.45)] my-8 animate-pop-3d text-white text-center">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-slate-300 hover:bg-pink-500/25 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-pink-500/20 border border-pink-400/30 text-pink-300">
            <Lock className="h-6 w-6" />
          </div>
          <h3 className="mt-4 font-display text-2xl font-extrabold text-white">
            Subscription Required
          </h3>
          <p className="mt-2 text-sm text-slate-300">
            Activate a membership pass starting at ₹99/day to send booking requests and chat with {companion.display_name}.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <Link
              to="/plans"
              state={{ from: `/companion/${companion.id}` }}
              onClick={onClose}
              className="rounded-full btn-3d-pink px-6 py-3 text-sm font-bold text-white"
            >
              View Subscription Plans →
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/15 bg-white/5 px-6 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/10"
            >
              Maybe Later
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-lg rounded-3xl glass-card-dark border border-pink-500/30 p-6 sm:p-7 shadow-[0_30px_90px_-15px_rgba(255,46,136,0.45)] my-8 animate-pop-3d text-white">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-slate-300 hover:bg-pink-500/25 hover:text-white transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="inline-flex items-center gap-1.5 rounded-full bg-pink-500/15 border border-pink-400/30 px-3 py-1 text-[11px] font-bold text-pink-300">
          <Sparkles className="h-3.5 w-3.5" /> Instant Booking Request
        </div>

        <h3 className="mt-2 font-display text-2xl font-extrabold text-white">
          Book {companion.display_name}
        </h3>
        <p className="mt-1 text-xs text-slate-300">
          Chat unlocks automatically once {companion.display_name} accepts your request.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200 space-y-1.5">
            <p>{error}</p>
            {(error.toLowerCase().includes('subscription') || error.toLowerCase().includes('verification required')) && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate('/plans', { state: { from: `/companion/${companion.id}` } });
                }}
                className="inline-block rounded-full bg-pink-500 px-3 py-1 text-[11px] font-bold text-white"
              >
                Choose Subscription Plan →
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-pink-200/80 mb-1.5">
              Select Activity
            </label>
            <select
              value={activityId}
              onChange={(e) => setActivityId(e.target.value)}
              required
              className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white focus:border-pink-400 focus:outline-none"
            >
              {activities.map((act) => (
                <option key={act.activity_id} value={act.activity_id}>
                  {act.name} — ₹{act.price_inr} ({act.duration_label || '2 Hours'})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-pink-200/80 mb-1.5">
                <Calendar className="inline h-3.5 w-3.5 mr-1 text-pink-400" /> Date
              </label>
              <input
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                required
                className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3 py-2.5 text-sm text-white focus:border-pink-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-pink-200/80 mb-1.5">
                Duration
              </label>
              <select
                value={durationHours}
                onChange={(e) => setDurationHours(e.target.value)}
                className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3 py-2.5 text-sm text-white focus:border-pink-400 focus:outline-none"
              >
                <option value={1}>1 Hour</option>
                <option value={2}>2 Hours</option>
                <option value={3}>3 Hours</option>
                <option value={4}>4 Hours</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-pink-200/80 mb-1.5">
              <Clock className="inline h-3.5 w-3.5 mr-1 text-pink-400" /> Start Time Slot
            </label>
            <div className="grid grid-cols-4 gap-2">
              {TIME_SLOTS.map((slot) => {
                const taken = isSlotBooked(slot);
                const selected = startTime === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={taken}
                    onClick={() => setStartTime(slot)}
                    className={`rounded-xl py-2 text-xs font-bold border transition-all ${
                      taken
                        ? 'border-white/5 bg-white/5 text-slate-500 line-through cursor-not-allowed'
                        : selected
                        ? 'border-pink-400 btn-3d-pink text-white'
                        : 'border-white/15 bg-white/5 text-slate-200 hover:border-pink-400/50'
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-pink-200/80 mb-1.5">
              <MapPin className="inline h-3.5 w-3.5 mr-1 text-pink-400" /> Mutually Agreed Public Venue
            </label>
            <input
              type="text"
              value={publicVenue}
              onChange={(e) => setPublicVenue(e.target.value)}
              placeholder="e.g. Blue Tokai Coffee, Khan Market"
              required
              className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus:border-pink-400 focus:outline-none"
            />
            {spots.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {spots.slice(0, 4).map((spot) => (
                  <button
                    key={spot}
                    type="button"
                    onClick={() => setPublicVenue(spot)}
                    className="rounded-full bg-white/10 border border-white/10 px-2.5 py-1 text-[11px] font-medium text-pink-200 hover:bg-pink-500/25"
                  >
                    + {spot}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-pink-200/80 mb-1.5">
              Activity Note (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Share movie preference, coffee spot idea, or event dress code..."
              className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2 text-sm text-white placeholder-slate-400 focus:border-pink-400 focus:outline-none"
            />
          </div>

          {/* Transparent Pricing Breakdown */}
          <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-300">
              <span>Companion Activity Fee</span>
              <span className="font-semibold text-white">₹{activityPrice}</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Platform Safety & Service Fee</span>
              <span className="font-semibold text-white">₹{platformFee}</span>
            </div>
            <div className="border-t border-white/10 pt-1.5 flex justify-between text-sm font-extrabold text-pink-300">
              <span>Total Estimate</span>
              <span>₹{totalAmount}</span>
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={agreedSafety}
              onChange={(e) => setAgreedSafety(e.target.checked)}
              className="mt-0.5 rounded border-white/30 text-pink-500 focus:ring-pink-500"
            />
            <span>
              I confirm I am 18+ and agree this is a <strong className="text-white">strictly platonic public meetup</strong>. Physical intimacy, escorting, or harassment is strictly prohibited.
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full btn-3d-pink py-3.5 text-sm font-bold text-white disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <ShieldCheck className="h-4 w-4" />
            {submitting ? 'Sending Request...' : user ? 'Send Booking Request' : 'Login to Book'}
          </button>
        </form>
      </div>
    </div>
  );
}
