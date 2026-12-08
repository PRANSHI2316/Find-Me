import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bell,
  Calendar,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  Heart,
  LogOut,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  Star,
  User,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import SubscriptionPlansGrid from '../components/SubscriptionPlansGrid';
import MeetupCheckinCard from '../components/MeetupCheckinCard';

export default function CustomerDashboard() {
  const { user, membership, kyc, accessStatus, hasActiveSubscription, socket, refreshMe, logout, setUnreadNotifications } = useAuth();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(searchParams.get('tab') || 'subscription');
  const [bookings, setBookings] = useState([]);
  const [favourites, setFavourites] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [payments, setPayments] = useState([]);
  const [paymentNotice, setPaymentNotice] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    city: user?.city || '',
    bio: user?.bio || '',
    gender: user?.gender || 'male',
    dob: user?.dob ? String(user.dob).slice(0, 10) : '',
  });
  const [avatarFile, setAvatarFile] = useState(null);

  const [kycForm, setKycForm] = useState({
    legalName: user?.name || '',
    dob: user?.dob ? String(user.dob).slice(0, 10) : '',
    idType: 'aadhaar',
    idNumber: '',
  });
  const [kycDoc, setKycDoc] = useState(null);
  const [kycSelfie, setKycSelfie] = useState(null);
  const [kycLoading, setKycLoading] = useState(false);

  const [reviewBooking, setReviewBooking] = useState(null);
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '' });

  const loadAll = async () => {
    try {
      const [bRes, fRes, nRes, payRes] = await Promise.all([
        apiRequest('/bookings/my?scope=customer'),
        apiRequest('/social/favourites'),
        apiRequest('/social/notifications'),
        apiRequest('/payments/my'),
      ]);
      setBookings(bRes.bookings || []);
      setFavourites(fRes.favourites || []);
      setNotifications(nRes.notifications || []);
      setUnreadNotifications(nRes.unreadCount || 0);
      setPayments(payRes.payments || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onCheckin = () => loadAll();
    socket.on('booking:checkin_updated', onCheckin);
    return () => socket.off('booking:checkin_updated', onCheckin);
  }, [socket]);

  const handleCancelBooking = async (bookingId) => {
    try {
      await apiRequest(`/bookings/${bookingId}/status`, {
        method: 'PATCH',
        body: { status: 'cancelled', reason: 'Cancelled by customer' },
      });
      loadAll();
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handleRazorpayCheckout = async ({ paymentType, bookingId, membershipPlanId, label }) => {
    setPaymentNotice('');
    setStatusMsg('');
    try {
      const orderData = await apiRequest('/payments/create-order', {
        method: 'POST',
        body: { paymentType, bookingId, membershipPlanId },
      });
      if (orderData.provider === 'mock') {
        const verifyRes = await apiRequest('/payments/verify', {
          method: 'POST',
          body: { razorpay_order_id: orderData.order.id, paymentMethod: 'mock_upi' },
        });
        setStatusMsg(
          verifyRes.activation
            ? `${verifyRes.activation.planName} activated! Payment verified.`
            : 'Booking payment simulated & verified successfully!'
        );
        await refreshMe();
        await loadAll();
        return;
      }
      if (!window.Razorpay) {
        setPaymentNotice('Razorpay Checkout script failed to load. Please refresh the page.');
        return;
      }
      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.order.amount,
        currency: 'INR',
        name: 'Find Me',
        description: label || (paymentType === 'membership' ? 'Subscription Plan' : 'Booking Payment'),
        order_id: orderData.order.id,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        theme: { color: '#ec4899' },
        handler: async (response) => {
          try {
            const verifyRes = await apiRequest('/payments/verify', { method: 'POST', body: response });
            setStatusMsg(
              verifyRes.activation
                ? `${verifyRes.activation.planName} activated! Payment verified.`
                : 'Payment verified successfully!'
            );
            await refreshMe();
            await loadAll();
          } catch (vErr) {
            setPaymentNotice(vErr.message);
          }
        },
        modal: {
          ondismiss: () => {
            setPaymentNotice('Checkout closed before payment completion.');
          },
        },
      });
      rzp.on('payment.failed', (resp) => {
        setPaymentNotice(`Payment failed: ${resp.error?.description || 'Transaction unsuccessful'}`);
      });
      rzp.open();
    } catch (err) {
      setPaymentNotice(err.message);
    }
  };

  const handleSubmitKyc = async (e) => {
    e.preventDefault();
    setPaymentNotice('');
    setStatusMsg('');
    if (!kycDoc) {
      setPaymentNotice('Please upload your Government ID document.');
      return;
    }
    const fd = new FormData();
    fd.append('legalName', kycForm.legalName);
    fd.append('dob', kycForm.dob);
    fd.append('idType', kycForm.idType);
    fd.append('idNumber', kycForm.idNumber);
    fd.append('document', kycDoc);
    if (kycSelfie) fd.append('selfie', kycSelfie);

    setKycLoading(true);
    try {
      const res = await apiRequest('/kyc/submit', { method: 'POST', body: fd });
      setStatusMsg(res.message);
      setKycForm((prev) => ({ ...prev, idNumber: '' }));
      setKycDoc(null);
      setKycSelfie(null);
      await refreshMe();
    } catch (err) {
      setPaymentNotice(err.message);
    } finally {
      setKycLoading(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('name', profileForm.name);
    fd.append('city', profileForm.city);
    fd.append('bio', profileForm.bio);
    fd.append('gender', profileForm.gender);
    if (profileForm.dob) fd.append('dob', profileForm.dob);
    if (avatarFile) fd.append('avatar', avatarFile);
    await apiRequest('/auth/profile', { method: 'PUT', body: fd });
    await refreshMe();
    setStatusMsg('Profile updated successfully.');
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    try {
      await apiRequest(`/bookings/${reviewBooking.id}/review`, {
        method: 'POST',
        body: reviewForm,
      });
      setReviewBooking(null);
      setStatusMsg('Review submitted!');
      loadAll();
    } catch (err) {
      setPaymentNotice(err.message);
    }
  };

  const markAllRead = async () => {
    await apiRequest('/social/notifications/read-all', { method: 'PATCH' });
    loadAll();
  };

  const badgeColor = (st) => {
    if (st === 'accepted' || st === 'approved' || st === 'verified' || st === 'active') return 'bg-emerald-100 text-emerald-800';
    if (st === 'completed') return 'bg-blue-100 text-blue-800';
    if (st === 'rejected' || st === 'cancelled' || st === 'failed' || st === 'expired') return 'bg-rose-100 text-rose-700';
    return 'bg-amber-100 text-amber-800';
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt="" className="h-14 w-14 rounded-2xl object-cover border border-slate-200" />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 font-display font-bold text-xl">
                {user?.name?.[0] || 'U'}
              </div>
            )}
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
                Welcome, {user?.name}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500">
                Email: <strong>{user?.is_email_verified ? 'Verified' : 'Unverified'}</strong> • Mobile:{' '}
                <strong>{user?.is_phone_verified ? 'Verified' : 'Unverified'}</strong> • KYC:{' '}
                <strong className="capitalize">{user?.kyc_status || 'unsubmitted'}</strong>
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Link to="/explore" className="rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-700">
              Browse Companions
            </Link>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>

        {/* Access Flow Progress Checklist */}
        {accessStatus && !accessStatus.fullAccess && (
          <div className="mt-6 rounded-2xl border border-rose-200 bg-white p-5 shadow-sm">
            <h2 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-600" /> Complete Account Activation to Unlock Booking & Chat
            </h2>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div className={`rounded-xl p-3 border ${accessStatus.emailVerified ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
                <p className="font-bold">1. Email OTP</p>
                <p className="mt-0.5">{accessStatus.emailVerified ? 'Verified ✓' : <Link to="/verify-account" className="text-rose-600 underline font-semibold">Verify Email</Link>}</p>
              </div>
              <div className={`rounded-xl p-3 border ${accessStatus.phoneVerified ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
                <p className="font-bold">2. Mobile OTP</p>
                <p className="mt-0.5">{accessStatus.phoneVerified ? 'Verified ✓' : <Link to="/verify-account" className="text-rose-600 underline font-semibold">Verify Mobile</Link>}</p>
              </div>
              <div className={`rounded-xl p-3 border ${accessStatus.activeSubscription ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
                <p className="font-bold">3. Subscription</p>
                <p className="mt-0.5">{accessStatus.activeSubscription ? `Active (${membership?.remaining_days}d left) ✓` : <button type="button" onClick={() => setTab('subscription')} className="text-rose-600 underline font-semibold">Choose Plan</button>}</p>
              </div>
              <div className={`rounded-xl p-3 border ${accessStatus.kycApproved ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
                <p className="font-bold">4. Gov ID KYC</p>
                <p className="mt-0.5 capitalize">{accessStatus.kycApproved ? 'Approved ✓' : <button type="button" onClick={() => setTab('kyc')} className="text-rose-600 underline font-semibold">Status: {user?.kyc_status}</button>}</p>
              </div>
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
            {statusMsg}
          </div>
        )}
        {paymentNotice && (
          <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs sm:text-sm text-amber-900">
            <strong>Notice:</strong> {paymentNotice}
          </div>
        )}

        {/* Tabs */}
        <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { id: 'subscription', label: 'Subscription Plans', icon: CreditCard },
            { id: 'kyc', label: 'KYC Verification', icon: FileCheck2 },
            { id: 'bookings', label: 'My Bookings', icon: Calendar },
            { id: 'payments', label: 'Payment History', icon: ShieldCheck },
            { id: 'favourites', label: 'Favourites', icon: Heart },
            { id: 'notifications', label: 'Notifications', icon: Bell },
            { id: 'profile', label: 'Profile & Settings', icon: User },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${tab === t.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </div>

        {/* 1. SUBSCRIPTION PLANS TAB (All 5 Plans + Simulated / Razorpay Checkout) */}
        {tab === 'subscription' && (
          <div className="mt-6">
            <SubscriptionPlansGrid
              theme="light"
              onSubscribed={() => {
                loadAll();
              }}
            />
          </div>
        )}

        {/* 2. GOVERNMENT ID / KYC VERIFICATION TAB */}
        {tab === 'kyc' && (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-3xl border border-slate-200 bg-white p-6 space-y-4 h-fit">
              <h2 className="font-display text-lg font-bold text-slate-900">KYC Verification Status</h2>
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${badgeColor(user?.kyc_status)}`}>
                  {user?.kyc_status || 'unsubmitted'}
                </span>
              </div>
              {kyc ? (
                <div className="rounded-2xl bg-slate-50 p-4 text-xs space-y-2">
                  <p><strong>Legal Name:</strong> {kyc.legal_name}</p>
                  <p><strong>ID Type:</strong> {kyc.id_type.replace('_', ' ').toUpperCase()}</p>
                  <p><strong>Masked ID Number:</strong> {kyc.id_number_masked}</p>
                  <p><strong>Verification Mode:</strong> {kyc.provider_name}</p>
                  {kyc.rejection_reason && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-rose-800">
                      <strong>Rejection Reason:</strong> {kyc.rejection_reason}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  Submit your Government ID (Aadhaar Card, Passport, Driving Licence, or Voter ID). Documents are stored in private storage, sensitive ID numbers are AES-256 encrypted, and access is restricted strictly to authorized admins.
                </p>
              )}
            </div>

            <div className="lg:col-span-7 rounded-3xl border border-slate-200 bg-white p-6">
              {user?.kyc_status === 'approved' ? (
                <div className="py-8 text-center">
                  <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                  <h3 className="mt-3 font-display text-xl font-bold text-slate-900">KYC Approved</h3>
                  <p className="mt-1 text-sm text-slate-600">Your identity verification is complete.</p>
                </div>
              ) : user?.kyc_status === 'pending' ? (
                <div className="py-8 text-center">
                  <ShieldCheck className="mx-auto h-12 w-12 text-amber-500" />
                  <h3 className="mt-3 font-display text-xl font-bold text-slate-900">KYC Pending Admin Review</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Your documents are stored securely in private storage and awaiting administrator approval.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmitKyc} className="space-y-4">
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {user?.kyc_status === 'rejected' ? 'Resubmit Government ID KYC' : 'Submit Government ID KYC'}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Legal Name (as on ID) *</label>
                      <input
                        type="text"
                        required
                        value={kycForm.legalName}
                        onChange={(e) => setKycForm({ ...kycForm, legalName: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Date of Birth (18+) *</label>
                      <input
                        type="date"
                        required
                        value={kycForm.dob}
                        onChange={(e) => setKycForm({ ...kycForm, dob: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Government ID Type *</label>
                      <select
                        value={kycForm.idType}
                        onChange={(e) => setKycForm({ ...kycForm, idType: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                      >
                        <option value="aadhaar">Aadhaar Card</option>
                        <option value="passport">Passport</option>
                        <option value="driving_licence">Driving Licence</option>
                        <option value="voter_id">Voter ID</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">ID Number (Encrypted at Rest) *</label>
                      <input
                        type="text"
                        required
                        placeholder={kycForm.idType === 'aadhaar' ? '12-digit Aadhaar number' : 'Document ID number'}
                        value={kycForm.idNumber}
                        onChange={(e) => setKycForm({ ...kycForm, idNumber: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">ID Document Upload (JPG/PNG/PDF) *</label>
                      <input type="file" required accept="image/*,.pdf" onChange={(e) => setKycDoc(e.target.files[0])} className="text-xs w-full" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Selfie Photo (Recommended)</label>
                      <input type="file" accept="image/*" onChange={(e) => setKycSelfie(e.target.files[0])} className="text-xs w-full" />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={kycLoading}
                    className="rounded-xl bg-rose-600 px-6 py-3 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                  >
                    {kycLoading ? 'Uploading Securely...' : 'Submit KYC for Admin Verification'}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* 3. BOOKINGS TAB */}
        {tab === 'bookings' && (
          <div className="mt-6 space-y-4">
            {bookings.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center">
                <p className="font-display font-bold text-slate-900">No bookings yet</p>
                <p className="mt-1 text-sm text-slate-500">Find a companion for coffee, movies, or city walks.</p>
                <Link to="/explore" className="mt-4 inline-block rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white">
                  Explore Companions
                </Link>
              </div>
            ) : (
              bookings.map((b) => (
                <div key={b.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-bold text-slate-400">{b.booking_code}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${badgeColor(b.status)}`}>
                        {b.status}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        Payment: {b.payment_status}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      {b.activity_name} with {b.companion_name}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {String(b.booking_date).slice(0, 10)} at {b.start_time} ({b.duration_hours} hrs) • Venue: <strong>{b.public_venue}</strong>
                    </p>
                    <p className="text-xs font-semibold text-slate-800">
                      Activity: ₹{b.activity_price_inr} + Fee: ₹{b.platform_fee_inr} = Total: ₹{b.total_amount_inr}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {['accepted', 'completed'].includes(b.status) && (
                      <Link
                        to={`/messages/${b.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-600"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Chat {b.unread_count > 0 ? `(${b.unread_count})` : ''}
                      </Link>
                    )}
                    {b.status === 'accepted' && b.payment_status !== 'paid' && (
                      <button
                        type="button"
                        onClick={() => handleRazorpayCheckout({ paymentType: 'booking', bookingId: b.id, label: `Booking ${b.booking_code}` })}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <CreditCard className="h-3.5 w-3.5" /> Pay ₹{b.total_amount_inr}
                      </button>
                    )}
                    {['pending', 'accepted'].includes(b.status) && (
                      <button
                        type="button"
                        onClick={() => handleCancelBooking(b.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancel
                      </button>
                    )}
                    {b.status === 'completed' && !b.has_review && (
                      <button
                        type="button"
                        onClick={() => setReviewBooking(b)}
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800"
                      >
                        <Star className="h-3.5 w-3.5" /> Leave Review
                      </button>
                    )}
                  </div>
                  </div>
                  <MeetupCheckinCard
                    booking={b}
                    counterpartyName={b.companion_name}
                    onVerified={loadAll}
                  />
                </div>
              ))
            )}
          </div>
        )}

        {/* 4. PAYMENT HISTORY TAB */}
        {tab === 'payments' && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type / Item</th>
                  <th className="px-4 py-3">Order / Payment ID</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">{new Date(p.created_at).toLocaleString()}</td>
                    <td className="px-4 py-3 font-semibold">{p.plan_name || p.booking_code || p.payment_type}</td>
                    <td className="px-4 py-3 font-mono text-[11px]">{p.razorpay_payment_id || p.razorpay_order_id}</td>
                    <td className="px-4 py-3 uppercase">{p.payment_method || 'Razorpay'}</td>
                    <td className="px-4 py-3 font-bold">₹{p.amount_inr}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${badgeColor(p.status)}`}>
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {payments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No payment transactions yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 5. FAVOURITES */}
        {tab === 'favourites' && (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {favourites.length === 0 ? (
              <p className="text-sm text-slate-500">No favourite companions saved yet.</p>
            ) : (
              favourites.map((f) => (
                <Link key={f.id} to={`/companion/${f.id}`} className="rounded-2xl border border-slate-200 bg-white p-4 flex items-center gap-4 hover:border-rose-300">
                  <img src={f.photos?.[0] || '/images/companion-f1.jpg'} alt="" className="h-16 w-16 rounded-xl object-cover" />
                  <div>
                    <p className="font-display font-bold text-slate-900">{f.display_name}, {f.age}</p>
                    <p className="text-xs text-slate-500">{f.city_name} • From ₹{f.starting_price}</p>
                  </div>
                </Link>
              ))
            )}
          </div>
        )}

        {/* 6. NOTIFICATIONS */}
        {tab === 'notifications' && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold">Notifications</h2>
              <button type="button" onClick={markAllRead} className="text-xs font-semibold text-rose-600 hover:underline">
                Mark all as read
              </button>
            </div>
            <div className="space-y-3">
              {notifications.map((n) => (
                <div key={n.id} className={`rounded-xl p-3.5 border ${n.is_read ? 'border-slate-100 bg-white' : 'border-rose-200 bg-rose-50/40'}`}>
                  <p className="text-sm font-bold text-slate-900">{n.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{n.body}</p>
                </div>
              ))}
              {notifications.length === 0 && <p className="text-sm text-slate-500">No notifications yet.</p>}
            </div>
          </div>
        )}

        {/* 7. EDIT PROFILE & ACCOUNT SETTINGS */}
        {tab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="mt-6 max-w-xl rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">Profile & Account Settings</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="text"
                placeholder="Full Name"
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                placeholder="City"
                value={profileForm.city}
                onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              <input
                type="date"
                value={profileForm.dob}
                onChange={(e) => setProfileForm({ ...profileForm, dob: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              <select
                value={profileForm.gender}
                onChange={(e) => setProfileForm({ ...profileForm, gender: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="non-binary">Non-binary</option>
              </select>
            </div>
            <textarea
              rows={3}
              placeholder="Short bio"
              value={profileForm.bio}
              onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Update Profile Picture</label>
              <input type="file" accept="image/*" onChange={(e) => setAvatarFile(e.target.files[0])} className="text-xs" />
            </div>
            <div className="flex items-center justify-between pt-2">
              <button type="submit" className="rounded-xl bg-rose-600 px-6 py-2.5 text-sm font-bold text-white">
                Save Changes
              </button>
              <Link to="/verify-account" className="text-xs font-semibold text-rose-600 hover:underline">
                Manage Email/Mobile Verification
              </Link>
            </div>
          </form>
        )}
      </div>

      {reviewBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <form onSubmit={handleSubmitReview} className="w-full max-w-md rounded-3xl bg-white p-6 space-y-4">
            <h3 className="font-display text-lg font-bold">Rate your meetup with {reviewBooking.companion_name}</h3>
            <select
              value={reviewForm.rating}
              onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value={5}>5 Stars — Excellent</option>
              <option value={4}>4 Stars — Very Good</option>
              <option value={3}>3 Stars — Good</option>
              <option value={2}>2 Stars — Fair</option>
              <option value={1}>1 Star — Poor</option>
            </select>
            <textarea
              rows={3}
              required
              placeholder="Share your honest experience..."
              value={reviewForm.comment}
              onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setReviewBooking(null)} className="flex-1 rounded-xl border py-2.5 text-xs font-semibold">
                Cancel
              </button>
              <button type="submit" className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white">
                Submit Review
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
