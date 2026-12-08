import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, FileCheck2, ShieldAlert, Upload } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function BecomePartnerPage() {
  const { user, companionProfile, register, refreshMe } = useAuth();
  const navigate = useNavigate();
  const [cities, setCities] = useState([]);
  const [activities, setActivities] = useState([]);
  const [selectedActs, setSelectedActs] = useState({});
  const [photos, setPhotos] = useState([]);
  const [govId, setGovId] = useState(null);
  const [selfie, setSelfie] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    fullName: user?.name || '',
    dob: '',
    gender: 'female',
    cityId: '',
    phone: user?.phone || '',
    email: user?.email || '',
    password: '',
    headline: '',
    bio: '',
    interests: 'Coffee, Movies, City Walks, Books',
    languages: 'English, Hindi',
  });

  useEffect(() => {
    if (!user) return;
    setForm((f) => ({
      ...f,
      fullName: f.fullName || user.name || '',
      phone: f.phone || user.phone || '',
      email: user.email || f.email || '',
    }));
  }, [user]);

  useEffect(() => {
    Promise.all([apiRequest('/public/cities'), apiRequest('/public/activities')]).then(([cRes, aRes]) => {
      const cList = cRes.cities || [];
      const aList = aRes.activities || [];
      setCities(cList);
      setActivities(aList);
      if (cList.length) setForm((f) => ({ ...f, cityId: String(cList[0].id) }));
      const initial = {};
      aList.slice(0, 4).forEach((a) => {
        initial[a.id] = { enabled: true, price_inr: a.default_min_price + 100, duration_label: '2 Hours' };
      });
      setSelectedActs(initial);
    });
  }, []);

  const toggleActivity = (act) => {
    setSelectedActs((prev) => {
      const curr = prev[act.id];
      if (curr?.enabled) {
        return { ...prev, [act.id]: { ...curr, enabled: false } };
      }
      return {
        ...prev,
        [act.id]: {
          enabled: true,
          price_inr: curr?.price_inr || act.default_min_price + 100,
          duration_label: curr?.duration_label || '2 Hours',
        },
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!govId || !selfie) {
      setError('Both Government ID and Live Verification Selfie are required.');
      return;
    }

    const actPayload = Object.entries(selectedActs)
      .filter(([, v]) => v.enabled)
      .map(([id, v]) => ({
        activity_id: Number(id),
        price_inr: Number(v.price_inr),
        duration_label: v.duration_label,
      }));

    if (!actPayload.length) {
      setError('Please select at least one activity and set its price.');
      return;
    }

    const fd = new FormData();
    fd.append('fullName', form.fullName);
    fd.append('dob', form.dob);
    fd.append('gender', form.gender);
    fd.append('cityId', form.cityId);
    fd.append('phone', form.phone);
    fd.append('email', form.email);
    if (!user) fd.append('password', form.password);
    fd.append('headline', form.headline);
    fd.append('bio', form.bio);
    fd.append(
      'interests',
      JSON.stringify(
        form.interests
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    fd.append(
      'languages',
      JSON.stringify(
        form.languages
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    fd.append('activities', JSON.stringify(actPayload));
    fd.append(
      'availabilitySchedule',
      JSON.stringify({
        Mon: ['16:00', '19:00'],
        Tue: ['16:00', '19:00'],
        Wed: ['16:00', '19:00'],
        Thu: ['16:00', '19:00'],
        Fri: ['16:00', '20:00'],
        Sat: ['11:00', '16:00', '20:00'],
        Sun: ['11:00', '16:00'],
      })
    );

    Array.from(photos).forEach((p) => fd.append('photos', p));
    fd.append('govId', govId);
    fd.append('selfie', selfie);

    setSubmitting(true);
    try {
      if (!user) {
        const regRes = await register({
          name: form.fullName,
          email: form.email,
          password: form.password,
          phone: form.phone,
          dob: form.dob,
          gender: form.gender,
        });
        if (regRes.requiresEmailConfirmation) {
          setError('Account created! Please confirm your email address, sign in, and then submit your partner documents.');
          return;
        }
      }
      await apiRequest('/companions/apply', { method: 'POST', body: fd });
      await refreshMe();
      navigate('/partner-dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (user && companionProfile) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 py-16">
        <div className="mx-auto max-w-xl px-4">
          <div className="rounded-3xl border border-emerald-200 bg-white p-8 shadow-sm text-center space-y-4">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <h1 className="font-display text-2xl font-extrabold text-slate-900">
              Your Companion Profile Is Ready
            </h1>
            <p className="text-sm text-slate-600">
              Signed in as <strong>{companionProfile.display_name}</strong> ({user.email}).{' '}
              {companionProfile.approval_status === 'approved'
                ? 'Your profile is live so other users can discover and book you.'
                : 'Manage or check your approval status from Partner Hub.'}
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link
                to="/partner-dashboard"
                className="rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-rose-700"
              >
                Open Partner Hub →
              </Link>
              <Link
                to={`/companion/${companionProfile.id}`}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                View Public Profile
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-12">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto">
          <span className="inline-block rounded-full bg-rose-100 px-3.5 py-1 text-xs font-bold text-rose-700">
            Companion Partner Onboarding • 18+ Only
          </span>
          <h1 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold text-slate-900">
            Earn Money by Becoming a Companion
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-600">
            Set your own activity prices, choose public venues you feel comfortable in, and accept only bookings that suit your schedule. Your profile publishes live immediately so members can discover and book you, and earns the ID Verified badge once our team reviews your ID & selfie.
          </p>
        </div>

        <div className="mt-8 rounded-2xl border border-rose-200 bg-rose-50/80 p-4 flex items-start gap-3 text-xs sm:text-sm text-rose-900">
          <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <strong>Strict Non-Dating / Non-Escort Policy:</strong> You must be at least 18 years old. Find Me strictly prohibits physical intimacy, escorting, or private-residence meetings.
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm space-y-8">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {/* Personal Info */}
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 border-b border-slate-100 pb-2">
              1. Identity & Basic Information
            </h2>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Legal Name</label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Date of Birth (Must be 18+)</label>
                <input
                  type="date"
                  required
                  value={form.dob}
                  onChange={(e) => setForm({ ...form, dob: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Gender</label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                >
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="non-binary">Non-binary</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">City</label>
                <select
                  value={form.cityId}
                  onChange={(e) => setForm({ ...form, cityId: e.target.value })}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                >
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Phone Number</label>
                <input
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
                <input
                  type="email"
                  required
                  disabled={Boolean(user)}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm disabled:bg-slate-100"
                />
              </div>
              {!user && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Account Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Profile Bio */}
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 border-b border-slate-100 pb-2">
              2. Profile Story & Interests
            </h2>
            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Short Headline</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Coffee lover, indie cinema fan & city explorer"
                  value={form.headline}
                  onChange={(e) => setForm({ ...form, headline: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Profile Description (About You)</label>
                <textarea
                  rows={3}
                  required
                  value={form.bio}
                  onChange={(e) => setForm({ ...form, bio: e.target.value })}
                  placeholder="Describe your hobbies, conversation style, and favorite activities..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Interests (comma separated)</label>
                  <input
                    type="text"
                    value={form.interests}
                    onChange={(e) => setForm({ ...form, interests: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Languages (comma separated)</label>
                  <input
                    type="text"
                    value={form.languages}
                    onChange={(e) => setForm({ ...form, languages: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Uploads */}
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 border-b border-slate-100 pb-2">
              3. Photos & Identity Verification
            </h2>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="rounded-2xl border-2 border-dashed border-slate-200 p-4 text-center cursor-pointer hover:border-rose-400">
                <Upload className="mx-auto h-6 w-6 text-rose-500" />
                <p className="mt-2 text-xs font-bold text-slate-800">Profile Photos</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {photos.length ? `${photos.length} file(s) selected` : 'JPG/PNG/WEBP/AVIF up to 10MB'}
                </p>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => setPhotos(e.target.files)}
                  className="hidden"
                />
              </label>

              <label className="rounded-2xl border-2 border-dashed border-slate-200 p-4 text-center cursor-pointer hover:border-rose-400">
                <FileCheck2 className="mx-auto h-6 w-6 text-rose-500" />
                <p className="mt-2 text-xs font-bold text-slate-800">Government ID *</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {govId ? govId.name : 'Aadhaar / PAN / Passport'}
                </p>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setGovId(e.target.files[0])}
                  className="hidden"
                />
              </label>

              <label className="rounded-2xl border-2 border-dashed border-slate-200 p-4 text-center cursor-pointer hover:border-rose-400">
                <CheckCircle2 className="mx-auto h-6 w-6 text-rose-500" />
                <p className="mt-2 text-xs font-bold text-slate-800">Verification Selfie *</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {selfie ? selfie.name : 'Clear front-facing selfie'}
                </p>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setSelfie(e.target.files[0])}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Activities & Pricing */}
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 border-b border-slate-100 pb-2">
              4. Activities & Your Pricing (INR)
            </h2>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activities.map((act) => {
                const state = selectedActs[act.id] || { enabled: false, price_inr: act.default_min_price + 100, duration_label: '2 Hours' };
                return (
                  <div
                    key={act.id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      state.enabled ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="font-display text-sm font-bold text-slate-900">{act.name}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(state.enabled)}
                        onChange={() => toggleActivity(act)}
                        className="rounded border-slate-300 text-rose-600"
                      />
                    </label>
                    {state.enabled && (
                      <div className="mt-3 flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-600">₹</span>
                        <input
                          type="number"
                          min="99"
                          value={state.price_inr}
                          onChange={(e) =>
                            setSelectedActs((prev) => ({
                              ...prev,
                              [act.id]: { ...prev[act.id], price_inr: e.target.value },
                            }))
                          }
                          className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-bold"
                        />
                        <input
                          type="text"
                          value={state.duration_label}
                          onChange={(e) =>
                            setSelectedActs((prev) => ({
                              ...prev,
                              [act.id]: { ...prev[act.id], duration_label: e.target.value },
                            }))
                          }
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-2xl bg-rose-600 py-4 text-sm font-bold text-white shadow-lg shadow-rose-600/20 hover:bg-rose-700 disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Submitting Application...' : 'Submit Partner Application for Admin Verification'}
          </button>
        </form>
      </div>
    </div>
  );
}
