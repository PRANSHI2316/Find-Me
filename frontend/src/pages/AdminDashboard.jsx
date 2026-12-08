import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  Calendar,
  CreditCard,
  FileCheck2,
  Flag,
  HelpCircle,
  Users,
  X,
} from 'lucide-react';
import { API_BASE, apiRequest, getToken } from '../api/client';

export default function AdminDashboard() {
  const [tab, setTab] = useState('kyc');
  const [overview, setOverview] = useState(null);
  const [kycApps, setKycApps] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [companions, setCompanions] = useState([]);
  const [users, setUsers] = useState([]);
  const [cities, setCities] = useState([]);
  const [activities, setActivities] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [reports, setReports] = useState([]);
  const [plans, setPlans] = useState([]);
  const [faqs, setFaqs] = useState([]);
  const [pricingSettings, setPricingSettings] = useState({ platform_fee_percent: 10, platform_fee_fixed_inr: 29 });
  const [msg, setMsg] = useState('');

  const [docPreviewUrl, setDocPreviewUrl] = useState(null);
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const [newCity, setNewCity] = useState({ name: '', state: '', tagline: '' });
  const [newActivity, setNewActivity] = useState({ name: '', description: '', default_min_price: 399 });
  const [newFaq, setNewFaq] = useState({ question: '', answer: '', category: 'General' });
  const [newPlan, setNewPlan] = useState({ name: '', price_inr: 249, duration_days: 365, description: '' });

  const loadAll = async () => {
    try {
      const [ov, ky, sb, co, us, ci, ac, bk, py, rp, pl, fq, st] = await Promise.all([
        apiRequest('/admin/overview'),
        apiRequest('/admin/kyc'),
        apiRequest('/admin/subscriptions'),
        apiRequest('/admin/companions'),
        apiRequest('/admin/users'),
        apiRequest('/admin/cities'),
        apiRequest('/admin/activities'),
        apiRequest('/admin/bookings'),
        apiRequest('/admin/payments'),
        apiRequest('/admin/reports'),
        apiRequest('/admin/plans'),
        apiRequest('/admin/faqs'),
        apiRequest('/admin/settings'),
      ]);
      setOverview(ov.stats);
      setKycApps(ky.kycApplications || []);
      setSubscriptions(sb.subscriptions || []);
      setCompanions(co.companions || []);
      setUsers(us.users || []);
      setCities(ci.cities || []);
      setActivities(ac.activities || []);
      setBookings(bk.bookings || []);
      setPayments(py.payments || []);
      setReports(rp.reports || []);
      setPlans(pl.plans || []);
      setFaqs(fq.faqs || []);
      if (st.settings?.pricing) setPricingSettings(st.settings.pricing);
    } catch (err) {
      setMsg(err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const viewPrivateKycFile = async (kycId, kind) => {
    try {
      const res = await fetch(`${API_BASE}/admin/kyc/${kycId}/document/${kind}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error('Unable to load private KYC document');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setDocPreviewUrl({ url, type: blob.type, title: `KYC #${kycId} — ${kind.toUpperCase()}` });
    } catch (err) {
      setMsg(err.message);
    }
  };

  const reviewKyc = async (id, status, rejection_reason = '') => {
    try {
      await apiRequest(`/admin/kyc/${id}/review`, {
        method: 'PATCH',
        body: { status, rejection_reason },
      });
      setMsg(`KYC #${id} marked ${status}.`);
      setRejectModal(null);
      setRejectReason('');
      loadAll();
    } catch (err) {
      setMsg(err.message);
    }
  };

  const reviewCompanion = async (id, approval_status, is_verified) => {
    await apiRequest(`/admin/companions/${id}/review`, {
      method: 'PATCH',
      body: { approval_status, is_verified },
    });
    setMsg(`Companion #${id} marked ${approval_status}.`);
    loadAll();
  };

  const toggleSuspend = async (u) => {
    await apiRequest(`/admin/users/${u.id}/suspend`, {
      method: 'PATCH',
      body: { is_suspended: !u.is_suspended },
    });
    setMsg(`User ${u.email} ${u.is_suspended ? 'reactivated' : 'suspended'}.`);
    loadAll();
  };

  const savePricingSettings = async (e) => {
    e.preventDefault();
    await apiRequest('/admin/settings', {
      method: 'PUT',
      body: { key: 'pricing', value: pricingSettings },
    });
    setMsg('Platform pricing configuration updated.');
  };

  const addCity = async (e) => {
    e.preventDefault();
    await apiRequest('/admin/cities', { method: 'POST', body: newCity });
    setNewCity({ name: '', state: '', tagline: '' });
    loadAll();
  };

  const addActivity = async (e) => {
    e.preventDefault();
    await apiRequest('/admin/activities', { method: 'POST', body: newActivity });
    setNewActivity({ name: '', description: '', default_min_price: 399 });
    loadAll();
  };

  const addFaq = async (e) => {
    e.preventDefault();
    await apiRequest('/admin/faqs', { method: 'POST', body: newFaq });
    setNewFaq({ question: '', answer: '', category: 'General' });
    loadAll();
  };

  const deleteFaq = async (id) => {
    await apiRequest(`/admin/faqs/${id}`, { method: 'DELETE' });
    loadAll();
  };

  const addPlan = async (e) => {
    e.preventDefault();
    await apiRequest('/admin/plans', { method: 'POST', body: newPlan });
    setNewPlan({ name: '', price_inr: 249, duration_days: 365, description: '' });
    loadAll();
  };

  const resolveReport = async (id, status) => {
    await apiRequest(`/admin/reports/${id}`, { method: 'PATCH', body: { status } });
    loadAll();
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-rose-600">Operations Console</span>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">Admin Dashboard</h1>
        </div>

        {msg && <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">{msg}</div>}

        {/* Overview KPIs */}
        {overview && (
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {[
              { label: 'Total Users', val: overview.totalUsers },
              { label: 'Email Verified', val: overview.emailVerifiedUsers },
              { label: 'Mobile Verified', val: overview.phoneVerifiedUsers },
              { label: 'Pending KYC', val: overview.pendingKycCount },
              { label: 'Active Subs', val: overview.activeSubscriptions },
              { label: 'Total Revenue', val: `₹${overview.verifiedRevenueInr}` },
              { label: 'Sub Revenue', val: `₹${overview.subscriptionRevenueInr}` },
              { label: 'Verified Tx', val: `${overview.verifiedTxCount} (${overview.failedTxCount} fail)` },
            ].map((k) => (
              <div key={k.label} className="rounded-2xl border border-slate-200 bg-white p-3.5">
                <p className="text-[10px] font-semibold uppercase text-slate-400">{k.label}</p>
                <p className="mt-1 font-display text-lg font-extrabold text-slate-900">{k.val}</p>
              </div>
            ))}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="mt-6 flex flex-wrap gap-2">
          {[
            { id: 'kyc', label: 'Pending KYC Queue', icon: FileCheck2 },
            { id: 'users', label: 'Registered Users', icon: Users },
            { id: 'subscriptions', label: 'Subscriptions', icon: CreditCard },
            { id: 'bookings', label: 'Bookings & Payments', icon: Calendar },
            { id: 'overview', label: 'Companion Profiles', icon: BadgeCheck },
            { id: 'cities', label: 'Cities & Activities', icon: Building2 },
            { id: 'pricing', label: 'Pricing & Plans', icon: CreditCard },
            { id: 'reports', label: 'Reports & Safety', icon: Flag },
            { id: 'faqs', label: 'Website FAQs', icon: HelpCircle },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                tab === t.id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              <t.icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          ))}
        </div>

        {/* 1. KYC QUEUE */}
        {tab === 'kyc' && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
              <strong className="text-slate-900">Where Aadhaar & ID Images Are Stored:</strong> Customer KYC documents are stored privately outside public <code className="rounded bg-slate-100 px-1 py-0.5">/uploads</code> in <code className="rounded bg-slate-100 px-1 py-0.5">backend/private_kyc/</code> and stream only to Admin below. Partner Gov IDs & selfies are also reviewable in the <strong>Companion Profiles</strong> tab.
            </div>
            {kycApps.length === 0 ? (
              <div className="rounded-2xl bg-white border p-8 text-center text-sm text-slate-500">
                No KYC submissions yet.
              </div>
            ) : (
              kycApps.map((k) => (
                <div key={k.id} className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-bold text-slate-900">{k.legal_name}</span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase">
                        {k.id_type.replace('_', ' ')} • {k.id_number_masked}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          k.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : k.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {k.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Account: {k.account_name} ({k.email} • {k.phone}) • DOB: {String(k.dob).slice(0, 10)}
                    </p>
                    <p className="text-[11px] text-slate-500">{k.provider_name}</p>
                    {k.rejection_reason && <p className="text-xs text-rose-600">Reason: {k.rejection_reason}</p>}
                    <div className="flex gap-2 pt-2">
                      {k.has_document && (
                        <button
                          type="button"
                          onClick={() => viewPrivateKycFile(k.id, 'document')}
                          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                        >
                          View Private ID Document
                        </button>
                      )}
                      {k.has_selfie && (
                        <button
                          type="button"
                          onClick={() => viewPrivateKycFile(k.id, 'selfie')}
                          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                        >
                          View Selfie
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => reviewKyc(k.id, 'approved')}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
                    >
                      Approve KYC
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectModal(k)}
                      className="rounded-xl border border-rose-200 px-4 py-2 text-xs font-bold text-rose-600"
                    >
                      Reject KYC
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* 2. REGISTERED USERS (with Email, Mobile, Subscription & KYC Status) */}
        {tab === 'users' && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Email Verified</th>
                  <th className="px-4 py-3">Mobile Verified</th>
                  <th className="px-4 py-3">Subscription</th>
                  <th className="px-4 py-3">KYC</th>
                  <th className="px-4 py-3">Role / Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{u.name}</p>
                      <p className="text-[11px] text-slate-500">{u.email} • {u.phone || '—'}</p>
                    </td>
                    <td className="px-4 py-3 font-bold">{u.is_email_verified ? <span className="text-emerald-600">Yes ✓</span> : <span className="text-amber-600">No</span>}</td>
                    <td className="px-4 py-3 font-bold">{u.is_phone_verified ? <span className="text-emerald-600">Yes ✓</span> : <span className="text-amber-600">No</span>}</td>
                    <td className="px-4 py-3">{u.active_plan_name || 'None'}</td>
                    <td className="px-4 py-3 capitalize font-semibold">{u.kyc_status}</td>
                    <td className="px-4 py-3 capitalize">
                      {u.role} • {u.is_suspended ? <span className="text-rose-600 font-bold">Suspended</span> : <span className="text-emerald-600 font-bold">Active</span>}
                    </td>
                    <td className="px-4 py-3">
                      {u.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => toggleSuspend(u)}
                          className="rounded-lg border border-slate-200 px-3 py-1 font-semibold hover:bg-slate-100"
                        >
                          {u.is_suspended ? 'Unsuspend' : 'Suspend'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 3. SUBSCRIPTIONS */}
        {tab === 'subscriptions' && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Starts</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3">Remaining</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subscriptions.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-bold">{s.user_name} ({s.user_email})</td>
                    <td className="px-4 py-3 font-semibold">{s.plan_name}</td>
                    <td className="px-4 py-3 font-bold">₹{s.price_inr}</td>
                    <td className="px-4 py-3">{new Date(s.starts_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3">{new Date(s.expires_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3 font-bold">{s.remaining_days} days</td>
                    <td className="px-4 py-3 uppercase font-bold">{s.status}</td>
                  </tr>
                ))}
                {subscriptions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No subscriptions purchased yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 4. COMPANION PROFILES */}
        {tab === 'overview' && (
          <div className="mt-6 space-y-4">
            {companions.map((c) => (
              <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-bold text-slate-900">
                      {c.display_name} ({c.age}y, {c.gender})
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold capitalize">
                      {c.approval_status}
                    </span>
                    {c.is_demo && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        Demo Profile
                      </span>
                    )}
                    {c.is_verified && (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        ID Verified
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {c.email} • {c.phone} • {c.city_name} • From ₹{c.starting_price}
                  </p>
                  <div className="flex gap-3 pt-2">
                    {c.gov_id_url && (
                      <button
                        type="button"
                        onClick={() =>
                          setDocPreviewUrl({
                            url: c.gov_id_url,
                            type: c.gov_id_url.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg',
                            title: `${c.display_name} — Government ID`,
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-slate-100"
                      >
                        Preview Gov ID / Aadhaar
                      </button>
                    )}
                    {c.selfie_url && (
                      <button
                        type="button"
                        onClick={() =>
                          setDocPreviewUrl({
                            url: c.selfie_url,
                            type: 'image/jpeg',
                            title: `${c.display_name} — Live Selfie`,
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-slate-100"
                      >
                        Preview Selfie
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => reviewCompanion(c.id, 'approved', !c.is_demo)}
                    className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white"
                  >
                    Approve & Publish
                  </button>
                  <button
                    type="button"
                    onClick={() => reviewCompanion(c.id, 'rejected', false)}
                    className="rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-600"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 5. BOOKINGS & PAYMENTS */}
        {tab === 'bookings' && (
          <div className="mt-6 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 overflow-x-auto">
              <h2 className="font-display text-base font-bold mb-3">Recent Bookings</h2>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Code</th>
                    <th className="px-3 py-2">Customer</th>
                    <th className="px-3 py-2">Companion</th>
                    <th className="px-3 py-2">Activity / Date</th>
                    <th className="px-3 py-2">Total</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Meetup Safety</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="px-3 py-2 font-mono">{b.booking_code}</td>
                      <td className="px-3 py-2">{b.customer_name}</td>
                      <td className="px-3 py-2">{b.companion_name}</td>
                      <td className="px-3 py-2">{b.activity_name} • {String(b.booking_date).slice(0, 10)}</td>
                      <td className="px-3 py-2 font-bold">₹{b.total_amount_inr}</td>
                      <td className="px-3 py-2 capitalize">{b.status} ({b.payment_status})</td>
                      <td className="px-3 py-2">
                        {b.mutual_checkin_verified ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            Mutual Verified ✓
                          </span>
                        ) : b.customer_verified_companion || b.companion_verified_customer ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            1/2 Verified
                          </span>
                        ) : b.has_checkin_codes ? (
                          <span className="text-[11px] font-semibold text-slate-600">PINs Issued</span>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 overflow-x-auto">
              <h2 className="font-display text-base font-bold mb-3">Payment Transactions</h2>
              {payments.length === 0 ? (
                <p className="text-xs text-slate-500">No Razorpay transactions recorded yet.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2">User</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Order / Payment ID</th>
                      <th className="px-3 py-2">Method</th>
                      <th className="px-3 py-2">Amount</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 font-bold">{p.user_name}</td>
                        <td className="px-3 py-2">{p.plan_name || p.booking_code || p.payment_type}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">{p.razorpay_payment_id || p.razorpay_order_id}</td>
                        <td className="px-3 py-2 uppercase">{p.payment_method || '—'}</td>
                        <td className="px-3 py-2 font-bold">₹{p.amount_inr}</td>
                        <td className="px-3 py-2 uppercase font-bold">{p.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* 6. CITIES & ACTIVITIES */}
        {tab === 'cities' && (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="font-display text-base font-bold">Manage Cities</h2>
              <form onSubmit={addCity} className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  <input required placeholder="City Name" value={newCity.name} onChange={(e) => setNewCity({ ...newCity, name: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
                  <input required placeholder="State" value={newCity.state} onChange={(e) => setNewCity({ ...newCity, state: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
                </div>
                <input placeholder="Tagline" value={newCity.tagline} onChange={(e) => setNewCity({ ...newCity, tagline: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
                <button type="submit" className="rounded-xl bg-rose-600 py-2 text-xs font-bold text-white">Add City</button>
              </form>
              <div className="max-h-64 overflow-y-auto divide-y text-xs">
                {cities.map((c) => (
                  <div key={c.id} className="py-2 flex justify-between">
                    <span className="font-semibold">{c.name} ({c.state})</span>
                    <span className="text-slate-400">/{c.slug}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="font-display text-base font-bold">Manage Activities</h2>
              <form onSubmit={addActivity} className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  <input required placeholder="Activity Name" value={newActivity.name} onChange={(e) => setNewActivity({ ...newActivity, name: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
                  <input type="number" required placeholder="Min Price" value={newActivity.default_min_price} onChange={(e) => setNewActivity({ ...newActivity, default_min_price: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
                </div>
                <input placeholder="Description" value={newActivity.description} onChange={(e) => setNewActivity({ ...newActivity, description: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
                <button type="submit" className="rounded-xl bg-rose-600 py-2 text-xs font-bold text-white">Add Activity</button>
              </form>
              <div className="max-h-64 overflow-y-auto divide-y text-xs">
                {activities.map((a) => (
                  <div key={a.id} className="py-2 flex justify-between">
                    <span className="font-semibold">{a.name}</span>
                    <span className="font-bold">Min ₹{a.default_min_price}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 7. PRICING & PLANS */}
        {tab === 'pricing' && (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={savePricingSettings} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-bold">Platform Service Fee Configuration</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Platform Fee Percent (%)</label>
                <input
                  type="number"
                  value={pricingSettings.platform_fee_percent}
                  onChange={(e) => setPricingSettings({ ...pricingSettings, platform_fee_percent: Number(e.target.value) })}
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Fixed Booking Fee (INR)</label>
                <input
                  type="number"
                  value={pricingSettings.platform_fee_fixed_inr}
                  onChange={(e) => setPricingSettings({ ...pricingSettings, platform_fee_fixed_inr: Number(e.target.value) })}
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>
              <button type="submit" className="rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white">
                Save Pricing Rules
              </button>
            </form>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-bold">Subscription Plans</h2>
              <form onSubmit={addPlan} className="grid grid-cols-3 gap-2">
                <input required placeholder="Plan Name" value={newPlan.name} onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
                <input type="number" required placeholder="₹ Price" value={newPlan.price_inr} onChange={(e) => setNewPlan({ ...newPlan, price_inr: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
                <button type="submit" className="rounded-xl bg-slate-900 text-xs font-bold text-white">Add Plan</button>
              </form>
              <div className="divide-y text-xs">
                {plans.filter((p) => p.is_active).map((p) => (
                  <div key={p.id} className="py-2 flex justify-between">
                    <span className="font-bold">{p.name} ({p.duration_days}d)</span>
                    <span className="font-bold">₹{p.price_inr}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 8. REPORTS */}
        {tab === 'reports' && (
          <div className="mt-6 space-y-3">
            {reports.length === 0 ? (
              <div className="rounded-2xl bg-white border p-8 text-center text-sm text-slate-500">No reports or blocks filed.</div>
            ) : (
              reports.map((r) => (
                <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-5 flex justify-between items-center gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase text-rose-600">{r.action_type} • {r.status}</p>
                    <p className="font-bold text-sm text-slate-900">{r.reporter_name} → {r.target_name}</p>
                    <p className="text-xs text-slate-600">{r.reason} — {r.details}</p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => resolveReport(r.id, 'resolved')} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white">
                      Resolve
                    </button>
                    <button type="button" onClick={() => resolveReport(r.id, 'dismissed')} className="rounded-lg border px-3 py-1.5 text-xs font-semibold">
                      Dismiss
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* 9. FAQS */}
        {tab === 'faqs' && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-base font-bold">Manage Website FAQs</h2>
            <form onSubmit={addFaq} className="space-y-2">
              <input required placeholder="Question" value={newFaq.question} onChange={(e) => setNewFaq({ ...newFaq, question: e.target.value })} className="w-full rounded-xl border px-3 py-2 text-xs" />
              <textarea required rows={2} placeholder="Answer" value={newFaq.answer} onChange={(e) => setNewFaq({ ...newFaq, answer: e.target.value })} className="w-full rounded-xl border px-3 py-2 text-xs" />
              <button type="submit" className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white">Add FAQ</button>
            </form>
            <div className="divide-y">
              {faqs.map((f) => (
                <div key={f.id} className="py-3 flex justify-between items-start gap-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{f.question}</p>
                    <p className="text-xs text-slate-600 mt-0.5">{f.answer}</p>
                  </div>
                  <button type="button" onClick={() => deleteFaq(f.id)} className="text-xs font-bold text-rose-600">
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Secure Authenticated Private KYC Document Preview Modal */}
      {docPreviewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4">
          <div className="relative w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => {
                URL.revokeObjectURL(docPreviewUrl.url);
                setDocPreviewUrl(null);
              }}
              className="absolute right-4 top-4 rounded-full p-2 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
            <h3 className="font-display text-base font-bold text-slate-900 mb-3">{docPreviewUrl.title}</h3>
            {docPreviewUrl.type === 'application/pdf' ? (
              <iframe src={docPreviewUrl.url} title={docPreviewUrl.title} className="w-full h-[500px] rounded-xl border" />
            ) : (
              <img src={docPreviewUrl.url} alt={docPreviewUrl.title} className="max-h-[500px] mx-auto rounded-xl object-contain" />
            )}
          </div>
        </div>
      )}

      {/* Reject KYC Modal */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 space-y-4">
            <h3 className="font-display text-lg font-bold">Reject KYC for {rejectModal.legal_name}</h3>
            <textarea
              rows={3}
              required
              placeholder="Enter clear reason for rejection so user can resubmit..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setRejectModal(null)} className="flex-1 rounded-xl border py-2.5 text-xs font-semibold">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => reviewKyc(rejectModal.id, 'rejected', rejectReason)}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
