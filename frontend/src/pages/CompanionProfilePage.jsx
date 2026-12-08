import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Calendar,
  Flag,
  Globe,
  Heart,
  MapPin,
  Shield,
  ShieldAlert,
  Star,
  UserX,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import BookingModal from '../components/BookingModal';
import PaywallModal from '../components/PaywallModal';

export default function CompanionProfilePage() {
  const { id } = useParams();
  const { user, hasActiveSubscription } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activePhoto, setActivePhoto] = useState(0);
  const [showBookModal, setShowBookModal] = useState(false);
  const [showPaywallModal, setShowPaywallModal] = useState(false);

  const handleBookAction = () => {
    if (!user) {
      navigate('/login', { state: { from: `/companion/${id}` } });
      return;
    }
    if (!['admin', 'companion'].includes(user.role) && !hasActiveSubscription) {
      setShowPaywallModal(true);
      return;
    }
    setShowBookModal(true);
  };
  const [reportModal, setReportModal] = useState(null); // 'report' | 'block' | null
  const [reason, setReason] = useState('Inappropriate behaviour');
  const [details, setDetails] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  useEffect(() => {
    setLoading(true);
    apiRequest(`/companions/${id}`)
      .then((res) => {
        setData(res);
        setActivePhoto(0);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const handleFavourite = async () => {
    if (!user) return navigate('/login');
    const res = await apiRequest(`/social/favourites/${id}`, { method: 'POST' });
    setData((prev) => ({
      ...prev,
      companion: { ...prev.companion, is_favourited: res.favourited },
    }));
  };

  const handleReportBlock = async (e) => {
    e.preventDefault();
    if (!user) return navigate('/login');
    try {
      const res = await apiRequest('/social/report-block', {
        method: 'POST',
        body: {
          companionId: Number(id),
          actionType: reportModal,
          reason,
          details,
        },
      });
      setFeedbackMsg(res.message);
      setReportModal(null);
      setDetails('');
    } catch (err) {
      setFeedbackMsg(err.message);
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-6xl px-4 py-16 text-center text-slate-500">Loading profile...</div>;
  }
  if (error || !data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h2 className="font-display text-2xl font-bold text-slate-900">Profile Unavailable</h2>
        <p className="mt-2 text-sm text-slate-600">{error || 'Companion not found.'}</p>
        <Link to="/explore" className="mt-5 inline-block rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white">
          Browse Companions
        </Link>
      </div>
    );
  }

  const { companion, activities, reviews, bookedSlots } = data;
  const photos = Array.isArray(companion.photos) && companion.photos.length ? companion.photos : ['/images/companion-f1.jpg'];
  const interests = Array.isArray(companion.interests) ? companion.interests : [];
  const languages = Array.isArray(companion.languages) ? companion.languages : [];
  const schedule = companion.availability_schedule || {};

  return (
    <div className="min-h-screen bg-[#0b050a] text-white py-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {feedbackMsg && (
          <div className="mb-6 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-4 py-3 text-sm font-medium text-emerald-200">
            {feedbackMsg}
          </div>
        )}

        {companion.is_demo && (
          <div className="mb-6 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-200 flex items-center gap-2">
            <Shield className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              <strong>Sample Demo Profile:</strong> This is a development preview profile demonstrating layout, pricing menus, and booking flows. It does not carry a live verification badge.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: Gallery & Actions */}
          <div className="lg:col-span-5 space-y-4">
            <div className="overflow-hidden rounded-3xl glass-card-dark shadow-2xl">
              <div className="aspect-[4/4.6] w-full bg-slate-900">
                <img
                  src={photos[activePhoto] || photos[0]}
                  alt={companion.display_name}
                  className="h-full w-full object-cover"
                />
              </div>
              {photos.length > 1 && (
                <div className="flex gap-2 p-3 overflow-x-auto bg-black/40 border-t border-white/10">
                  {photos.map((src, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActivePhoto(idx)}
                      className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                        activePhoto === idx ? 'border-pink-500 scale-105' : 'border-transparent opacity-65 hover:opacity-100'
                      }`}
                    >
                      <img src={src} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Safety & Report/Block */}
            <div className="rounded-2xl glass-card-dark p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-slate-300">
                <ShieldAlert className="h-4 w-4 text-pink-400 shrink-0 mt-0.5" />
                <span>
                  Strictly 18+ platonic social activities in mutually agreed public places. No dating, escorting, or physical intimacy.
                </span>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReportModal('report')}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  <Flag className="h-3.5 w-3.5" /> Report Profile
                </button>
                <button
                  type="button"
                  onClick={() => setReportModal('block')}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2 text-xs font-semibold text-slate-200 hover:bg-rose-500/20 hover:text-rose-300"
                >
                  <UserX className="h-3.5 w-3.5" /> Block User
                </button>
              </div>
            </div>
          </div>

          {/* Right: Details, Price Card, Availability, Reviews */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-3xl glass-card-dark p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                      {companion.display_name}, {companion.age}
                    </h1>
                    {companion.is_verified && !companion.is_demo ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-xs font-bold text-emerald-300">
                        <BadgeCheck className="h-4 w-4" /> ID & Selfie Verified
                      </span>
                    ) : companion.is_demo ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/35 px-3 py-1 text-xs font-bold text-amber-300">
                        Demo Profile
                      </span>
                    ) : (
                      <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-slate-300">
                        Verification Pending
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-slate-300">
                    <span className="flex items-center gap-1">
                      <MapPin className="h-4 w-4 text-pink-400" /> {companion.city_name}
                    </span>
                    <span className="flex items-center gap-1">
                      <Globe className="h-4 w-4 text-slate-400" /> {languages.join(', ')}
                    </span>
                    {Number(companion.review_count) > 0 && (
                      <span className="flex items-center gap-1 font-semibold text-amber-300">
                        <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                        {Number(companion.rating_avg).toFixed(1)} ({companion.review_count} reviews)
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleFavourite}
                    className="rounded-full border border-white/15 bg-white/5 p-3 hover:bg-pink-500/20 transition-colors"
                    title="Save to Favourites"
                  >
                    <Heart
                      className={`h-5 w-5 ${
                        companion.is_favourited ? 'fill-pink-500 text-pink-500' : 'text-slate-200'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={handleBookAction}
                    className="rounded-full btn-3d-pink px-6 py-3 text-sm font-bold text-white"
                  >
                    Book Now • From ₹{companion.starting_price}
                  </button>
                </div>
              </div>

              <p className="mt-4 text-base font-medium text-pink-200">{companion.headline}</p>

              <div className="mt-5 border-t border-white/10 pt-5">
                <h2 className="font-display text-xs font-bold uppercase tracking-wider text-pink-400">About Me</h2>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed whitespace-pre-line">{companion.bio}</p>
              </div>

              <div className="mt-6">
                <h2 className="font-display text-xs font-bold uppercase tracking-wider text-pink-400">
                  Interests & Hobbies
                </h2>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {interests.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-pink-500/15 border border-pink-400/25 px-3 py-1 text-xs font-semibold text-pink-200"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Activities & Price Menu */}
            <div className="rounded-3xl glass-card-dark p-6 sm:p-8">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-white">Activities & Transparent Rate Card</h2>
                <span className="text-xs text-slate-400">Configurable by companion</span>
              </div>

              <div className="mt-4 divide-y divide-white/10">
                {activities.map((act) => (
                  <div key={act.id} className="flex items-center justify-between py-3.5 gap-4">
                    <div>
                      <p className="font-display text-sm font-bold text-white">{act.name}</p>
                      <p className="text-xs text-slate-400">{act.duration_label} • {act.description}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-display text-base font-extrabold text-pink-300">₹{act.price_inr}</span>
                      <button
                        type="button"
                        onClick={handleBookAction}
                        className="rounded-full btn-3d-pink px-4 py-1.5 text-xs font-bold text-white"
                      >
                        Select
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Availability Schedule */}
            <div className="rounded-3xl glass-card-dark p-6 sm:p-8">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
                <Calendar className="h-5 w-5 text-pink-400" /> Weekly Availability Slots
              </h2>
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {Object.entries(schedule).map(([day, slots]) => (
                  <div key={day} className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{day}</span>
                    <span className="text-xs text-slate-300">
                      {Array.isArray(slots) && slots.length ? slots.join(', ') : 'Unavailable'}
                    </span>
                  </div>
                ))}
              </div>
              {bookedSlots.length > 0 && (
                <p className="mt-3 text-xs text-slate-400">
                  {bookedSlots.length} upcoming time slot(s) currently reserved — double-booking protection is active.
                </p>
              )}
            </div>

            {/* Reviews */}
            <div className="rounded-3xl glass-card-dark p-6 sm:p-8">
              <h2 className="font-display text-lg font-bold text-white">Reviews & Ratings</h2>
              {reviews.length === 0 ? (
                <p className="mt-3 text-sm text-slate-400">
                  No verified booking reviews yet. Reviews appear only after completed bookings.
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  {reviews.map((r) => (
                    <div key={r.id} className="rounded-2xl bg-white/5 border border-white/10 p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white">{r.customer_name}</span>
                        <span className="flex items-center gap-1 text-xs font-bold text-amber-300">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {r.rating}/5
                        </span>
                      </div>
                      {r.comment && <p className="mt-1.5 text-sm text-slate-300">{r.comment}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {showBookModal && (
        <BookingModal
          companion={companion}
          activities={activities}
          onClose={() => setShowBookModal(false)}
        />
      )}
      {showPaywallModal && (
        <PaywallModal
          title={`Subscribe to Book ${companion.display_name}`}
          subtitle="Activate a pass starting at ₹99/day to send booking requests and chat with companions."
          onClose={() => setShowPaywallModal(false)}
          onSubscribed={() => {
            setShowPaywallModal(false);
            setShowBookModal(true);
          }}
        />
      )}

      {reportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl glass-card-dark border border-pink-400/30 p-6 shadow-2xl animate-pop-3d text-white">
            <h3 className="font-display text-lg font-bold text-white capitalize">
              {reportModal} {companion.display_name}
            </h3>
            <form onSubmit={handleReportBlock} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Reason</label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#1a0b17] px-3 py-2 text-sm text-white"
                >
                  <option>Inappropriate behaviour</option>
                  <option>Suspicious or fake profile</option>
                  <option>Violates platonic companionship rules</option>
                  <option>Personal preference</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Details</label>
                <textarea
                  rows={3}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Share context for our Trust & Safety team..."
                  className="w-full rounded-xl border border-white/15 bg-[#1a0b17] px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReportModal(null)}
                  className="flex-1 rounded-full border border-white/20 py-2.5 text-xs font-semibold text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-full btn-3d-pink py-2.5 text-xs font-bold text-white"
                >
                  Confirm {reportModal}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
