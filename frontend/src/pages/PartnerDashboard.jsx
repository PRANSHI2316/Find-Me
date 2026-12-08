import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Calendar, Check, Clock, IndianRupee, MessageSquare, Settings, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import MeetupCheckinCard from '../components/MeetupCheckinCard';

export default function PartnerDashboard() {
  const { socket } = useAuth();
  const [data, setData] = useState(null);
  const [allActivities, setAllActivities] = useState([]);
  const [tab, setTab] = useState('bookings');
  const [actPrices, setActPrices] = useState({});
  const [profileForm, setProfileForm] = useState({ display_name: '', headline: '', bio: '', is_available: true });
  const [msg, setMsg] = useState('');

  const loadData = async () => {
    try {
      const [meRes, actsRes] = await Promise.all([
        apiRequest('/companions/me/profile'),
        apiRequest('/public/activities'),
      ]);
      setData(meRes);
      setAllActivities(actsRes.activities || []);
      setProfileForm({
        display_name: meRes.profile.display_name || '',
        headline: meRes.profile.headline || '',
        bio: meRes.profile.bio || '',
        is_available: meRes.profile.is_available,
      });
      const map = {};
      (meRes.activities || []).forEach((a) => {
        map[a.activity_id] = { enabled: a.is_enabled, price_inr: a.price_inr, duration_label: a.duration_label };
      });
      setActPrices(map);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onCheckin = () => loadData();
    socket.on('booking:checkin_updated', onCheckin);
    return () => socket.off('booking:checkin_updated', onCheckin);
  }, [socket]);

  const updateBookingStatus = async (bookingId, status) => {
    await apiRequest(`/bookings/${bookingId}/status`, { method: 'PATCH', body: { status } });
    setMsg(`Booking updated to ${status}.`);
    loadData();
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    await apiRequest('/companions/me/profile', { method: 'PUT', body: profileForm });
    setMsg('Partner profile updated.');
    loadData();
  };

  const saveActivities = async (e) => {
    e.preventDefault();
    const payload = Object.entries(actPrices)
      .filter(([, v]) => v.enabled)
      .map(([id, v]) => ({
        activity_id: Number(id),
        price_inr: Number(v.price_inr),
        duration_label: v.duration_label || '2 Hours',
        is_enabled: true,
      }));
    await apiRequest('/companions/me/activities', { method: 'PUT', body: { activities: payload } });
    setMsg('Activities & pricing updated.');
    loadData();
  };

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h2 className="font-display text-2xl font-bold">Partner Dashboard</h2>
        <p className="mt-2 text-sm text-slate-600">Loading or no partner profile found yet.</p>
        <Link to="/become-a-partner" className="mt-4 inline-block rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white">
          Apply as a Partner
        </Link>
      </div>
    );
  }

  const { profile, bookings, stats } = data;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Approval Status Banner */}
        {profile.approval_status === 'approved' && !profile.is_verified && !profile.is_demo && (
          <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <strong>Your Profile is Live!</strong> Other users can now see and book you on Find Me. Your <strong>ID Verified</strong> badge activates once admin completes reviewing your Government ID & selfie.
          </div>
        )}
        {profile.approval_status === 'pending' && (
          <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <strong>Verification Pending:</strong> Your partner profile is currently under admin review.
          </div>
        )}
        {profile.approval_status === 'rejected' && (
          <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            <strong>Application Rejected:</strong> {profile.rejection_reason || 'Please update your verification details.'}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
                {profile.display_name} — Partner Hub
              </h1>
              {profile.is_verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                  <BadgeCheck className="h-3.5 w-3.5" /> Verified
                </span>
              )}
            </div>
            <p className="text-sm text-slate-500">Manage booking requests, activity pricing, and availability.</p>
          </div>
          <Link to={`/companion/${profile.id}`} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-800">
            View Public Profile
          </Link>
        </div>

        {msg && <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">{msg}</div>}

        {/* Stats */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold text-slate-500">Pending Requests</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-amber-600">{stats.pending_count}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold text-slate-500">Accepted Upcoming</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-emerald-600">{stats.accepted_count}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold text-slate-500">Completed Meetups</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-slate-900">{stats.completed_count}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold text-slate-500">Projected Earnings</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-rose-600">₹{stats.projected_earnings}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-6 flex flex-wrap gap-2">
          {[
            { id: 'bookings', label: 'Booking Requests', icon: Calendar },
            { id: 'pricing', label: 'Activities & Pricing', icon: IndianRupee },
            { id: 'profile', label: 'Profile & Availability', icon: Settings },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
                tab === t.id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              <t.icon className="h-4 w-4" /> {t.label}
            </button>
          ))}
        </div>

        {tab === 'bookings' && (
          <div className="mt-6 space-y-4">
            {bookings.length === 0 ? (
              <div className="rounded-2xl bg-white border p-10 text-center text-sm text-slate-500">
                No booking requests received yet.
              </div>
            ) : (
              bookings.map((b) => (
                <div key={b.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono text-slate-400">{b.booking_code}</span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold capitalize">{b.status}</span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 capitalize">
                        Payment: {b.payment_status}
                      </span>
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold text-slate-900">
                      {b.activity_name} — {b.customer_name}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {String(b.booking_date).slice(0, 10)} at {b.start_time} • Public Venue: <strong>{b.public_venue}</strong>
                    </p>
                    <p className="text-xs font-bold text-emerald-700 mt-1">Your Earning: ₹{b.activity_price_inr}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {b.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => updateBookingStatus(b.id, 'accepted')}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
                        >
                          <Check className="h-3.5 w-3.5" /> Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => updateBookingStatus(b.id, 'rejected')}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-4 py-2 text-xs font-bold text-rose-600"
                        >
                          <X className="h-3.5 w-3.5" /> Reject
                        </button>
                      </>
                    )}
                    {b.status === 'accepted' && (
                      <>
                        <Link
                          to={`/messages/${b.id}`}
                          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
                        >
                          <MessageSquare className="h-3.5 w-3.5" /> Open Chat
                        </Link>
                        <button
                          type="button"
                          onClick={() => updateBookingStatus(b.id, 'completed')}
                          className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white"
                        >
                          Mark Completed
                        </button>
                      </>
                    )}
                  </div>
                  </div>
                  <MeetupCheckinCard
                    booking={b}
                    counterpartyName={b.customer_name}
                    onVerified={loadData}
                  />
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'pricing' && (
          <form onSubmit={saveActivities} className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">Configure Activities & Prices</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {allActivities.map((act) => {
                const st = actPrices[act.id] || { enabled: false, price_inr: act.default_min_price, duration_label: '2 Hours' };
                return (
                  <div key={act.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                    <label className="flex items-center justify-between font-bold text-sm">
                      <span>{act.name}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(st.enabled)}
                        onChange={(e) =>
                          setActPrices((prev) => ({ ...prev, [act.id]: { ...st, enabled: e.target.checked } }))
                        }
                      />
                    </label>
                    {st.enabled && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs">₹</span>
                        <input
                          type="number"
                          min="99"
                          value={st.price_inr}
                          onChange={(e) =>
                            setActPrices((prev) => ({ ...prev, [act.id]: { ...st, price_inr: e.target.value } }))
                          }
                          className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-bold"
                        />
                        <input
                          type="text"
                          value={st.duration_label}
                          onChange={(e) =>
                            setActPrices((prev) => ({ ...prev, [act.id]: { ...st, duration_label: e.target.value } }))
                          }
                          className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <button type="submit" className="rounded-xl bg-rose-600 px-6 py-2.5 text-sm font-bold text-white">
              Save Activity Rates
            </button>
          </form>
        )}

        {tab === 'profile' && (
          <form onSubmit={saveProfile} className="mt-6 max-w-xl rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">Profile & Availability</h2>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={profileForm.is_available}
                onChange={(e) => setProfileForm({ ...profileForm, is_available: e.target.checked })}
              />
              Accepting New Booking Requests
            </label>
            <input
              type="text"
              value={profileForm.display_name}
              onChange={(e) => setProfileForm({ ...profileForm, display_name: e.target.value })}
              placeholder="Display Name"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
            <input
              type="text"
              value={profileForm.headline}
              onChange={(e) => setProfileForm({ ...profileForm, headline: e.target.value })}
              placeholder="Headline"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
            <textarea
              rows={4}
              value={profileForm.bio}
              onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
            <button type="submit" className="rounded-xl bg-rose-600 px-6 py-2.5 text-sm font-bold text-white">
              Save Profile Settings
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
