import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, CreditCard, Lock, ShieldCheck, Sparkles, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

const PLAN_BADGES = {
  'monthly-plan': 'Most Popular',
  'yearly-plan': 'Best Value',
};

const BILLING_UNIT = {
  1: 'day',
  7: 'week',
  30: 'month',
  180: '6 months',
  365: 'year',
};

export default function SubscriptionPlansGrid({
  theme = 'dark',
  compact = false,
  onSubscribed,
}) {
  const { user, membership, hasActiveSubscription, refreshMe } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [plans, setPlans] = useState([]);
  const [gatewayConfig, setGatewayConfig] = useState({
    provider: 'mock',
    razorpayConfigured: false,
    mockEnabled: true,
  });
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [processing, setProcessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    Promise.all([apiRequest('/payments/plans'), apiRequest('/payments/config')])
      .then(([pRes, cRes]) => {
        setPlans(pRes.plans || []);
        if (cRes) setGatewayConfig(cRes);
      })
      .catch(() => {})
      .finally(() => setLoadingPlans(false));
  }, []);

  const launchRazorpayCheckout = async (orderPayload) => {
    if (!window.Razorpay) {
      throw new Error('Razorpay Checkout script failed to load. Please refresh the page.');
    }
    return new Promise((resolve, reject) => {
      const rzp = new window.Razorpay({
        key: orderPayload.keyId,
        amount: orderPayload.order.amount,
        currency: 'INR',
        name: 'Find Me',
        description: `${orderPayload.plan.name} (₹${orderPayload.plan.price_inr})`,
        order_id: orderPayload.order.id,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        theme: { color: '#ec4899' },
        handler: async (response) => {
          try {
            const verifyRes = await apiRequest('/payments/verify', { method: 'POST', body: response });
            resolve(verifyRes);
          } catch (vErr) {
            reject(vErr);
          }
        },
        modal: {
          ondismiss: () => reject(new Error('Checkout closed before payment completion.')),
        },
      });
      rzp.on('payment.failed', (resp) => {
        reject(new Error(resp.error?.description || 'Transaction unsuccessful'));
      });
      rzp.open();
    });
  };

  const handleSelectPlan = (plan) => {
    setErrorMsg('');
    setStatusMsg('');
    if (!user) {
      navigate('/login', { state: { from: `${location.pathname}${location.search}` } });
      return;
    }
    setCheckoutPlan(plan);
  };

  const handleConfirmPayment = async () => {
    if (!checkoutPlan) return;
    setProcessing(true);
    setErrorMsg('');
    setStatusMsg('');

    try {
      const res = await apiRequest('/payments/subscribe', {
        method: 'POST',
        body: {
          planId: checkoutPlan.id,
          paymentMethod,
        },
      });

      let finalResult = res;
      if (res.requiresCheckout) {
        finalResult = await launchRazorpayCheckout(res);
      }

      await refreshMe();
      const activePlanName = finalResult.activation?.planName || checkoutPlan.name;
      const expiryDate = finalResult.activation?.expiresAt
        ? new Date(finalResult.activation.expiresAt).toLocaleDateString()
        : '';
      setStatusMsg(
        `${activePlanName} activated${expiryDate ? ` (valid until ${expiryDate})` : ''}! You can now connect and message companions.`
      );
      setCheckoutPlan(null);
      if (onSubscribed) onSubscribed(finalResult);
    } catch (err) {
      setErrorMsg(err.message || 'Payment failed. Please try again.');
    } finally {
      setProcessing(false);
    }
  };

  const isDark = theme === 'dark';

  if (loadingPlans) {
    return (
      <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 ${compact ? 'lg:grid-cols-3' : ''}`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <div
            key={n}
            className={`h-64 rounded-3xl animate-pulse ${isDark ? 'bg-white/5' : 'bg-slate-200'}`}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Current Subscription Status Banner */}
      {hasActiveSubscription && membership ? (
        <div
          className={`rounded-3xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDark
              ? 'border-emerald-400/35 bg-emerald-500/10 text-white'
              : 'border-emerald-200 bg-emerald-50/80 text-slate-900'
          }`}
        >
          <div>
            <span className="rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white">
              ACTIVE SUBSCRIPTION
            </span>
            <h3 className="mt-2 font-display text-xl font-extrabold">{membership.plan_name}</h3>
            <p className={`text-xs sm:text-sm ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              Expires on <strong>{new Date(membership.expires_at).toLocaleDateString()}</strong> •{' '}
              <strong className={isDark ? 'text-emerald-300' : 'text-emerald-700'}>
                {membership.remaining_days} day(s) remaining
              </strong>
            </p>
          </div>
          <p className={`text-xs max-w-xs ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            Renew your current plan to extend your expiry date, or switch plans anytime.
          </p>
        </div>
      ) : user?.role === 'customer' ? (
        <div
          className={`rounded-2xl border p-4 text-xs sm:text-sm flex items-start gap-2.5 ${
            isDark
              ? 'border-pink-400/35 bg-pink-500/10 text-pink-100'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <Lock className={`h-4 w-4 shrink-0 mt-0.5 ${isDark ? 'text-pink-400' : 'text-amber-600'}`} />
          <div>
            <strong>Subscription Required:</strong> Activate any pass below to send connection/booking requests and message companions.
            {!gatewayConfig.razorpayConfigured && (
              <span className="block mt-1 opacity-85">
                Running in simulated payment mode — select a plan and click <strong>Subscribe Now</strong> to test instant activation.
              </span>
            )}
          </div>
        </div>
      ) : null}

      {statusMsg && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            isDark
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            isDark
              ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {errorMsg}
        </div>
      )}

      {/* 5 Plans Grid */}
      <div
        className={`grid grid-cols-1 gap-4 ${
          compact ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5'
        }`}
      >
        {plans.map((plan) => {
          const isCurrent = membership?.plan_id === plan.id;
          const badge = PLAN_BADGES[plan.slug];
          const unit = BILLING_UNIT[plan.duration_days] || `${plan.duration_days} days`;

          return (
            <div
              key={plan.id}
              className={`relative rounded-3xl border p-5 flex flex-col transition-all ${
                isDark
                  ? `glass-card-dark ${
                      isCurrent
                        ? 'border-emerald-400/60 ring-2 ring-emerald-400/30'
                        : badge
                        ? 'border-pink-400/50 shadow-[0_15px_45px_-12px_rgba(236,72,153,0.35)]'
                        : 'border-white/10'
                    }`
                  : `bg-white shadow-sm ${
                      isCurrent
                        ? 'border-emerald-400 ring-2 ring-emerald-200'
                        : badge
                        ? 'border-pink-300 ring-1 ring-pink-200'
                        : 'border-slate-200'
                    }`
              }`}
            >
              {badge && (
                <span className="self-start mb-2 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  <Sparkles className="h-3 w-3" /> {badge}
                </span>
              )}

              <span className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-pink-400' : 'text-rose-600'}`}>
                {plan.duration_days} {plan.duration_days === 1 ? 'Day' : 'Days'} Validity
              </span>
              <h3 className={`mt-1 font-display text-lg font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {plan.name}
              </h3>

              <div className="mt-2 flex items-baseline gap-1">
                <span className={`font-display text-3xl font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  ₹{plan.price_inr.toLocaleString('en-IN')}
                </span>
                <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>/ {unit}</span>
              </div>

              {!compact && (
                <p className={`mt-2 text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  {plan.description}
                </p>
              )}

              <ul className={`mt-4 space-y-1.5 text-xs flex-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {(plan.features || []).slice(0, compact ? 3 : 4).map((ft) => (
                  <li key={ft} className="flex items-start gap-2">
                    <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
                    <span>{ft}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => handleSelectPlan(plan)}
                className={`mt-5 w-full rounded-full py-2.5 text-xs font-bold text-white transition-all ${
                  isDark ? 'btn-3d-pink' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {!user
                  ? 'Login to Subscribe'
                  : isCurrent
                  ? 'Renew Plan'
                  : membership
                  ? 'Switch / Upgrade'
                  : 'Subscribe Now'}
              </button>
            </div>
          );
        })}
      </div>

      {/* Simulated / Gateway Checkout Confirmation Modal */}
      {checkoutPlan && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="relative w-full max-w-md rounded-3xl glass-card-dark border border-pink-500/35 p-6 shadow-2xl text-white animate-pop-3d">
            <button
              type="button"
              onClick={() => !processing && setCheckoutPlan(null)}
              className="absolute right-4 top-4 rounded-full bg-white/10 p-1.5 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="inline-flex items-center gap-1.5 rounded-full bg-pink-500/15 border border-pink-400/30 px-3 py-1 text-[11px] font-bold text-pink-300">
              <CreditCard className="h-3.5 w-3.5" />
              {gatewayConfig.razorpayConfigured ? 'Razorpay Checkout' : 'Simulated Payment Checkout'}
            </div>

            <h3 className="mt-3 font-display text-xl font-extrabold text-white">
              Confirm {checkoutPlan.name}
            </h3>
            <p className="mt-1 text-xs text-slate-300">
              {gatewayConfig.razorpayConfigured
                ? 'You will be redirected to Razorpay secure checkout.'
                : 'Placeholder mode active: confirming activates your subscription immediately in the database so you can test the full app end-to-end.'}
            </p>

            <div className="mt-4 rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-300">Selected Plan</span>
                <span className="font-bold text-white">{checkoutPlan.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-300">Validity Duration</span>
                <span className="font-bold text-white">
                  {checkoutPlan.duration_days} {checkoutPlan.duration_days === 1 ? 'Day' : 'Days'}
                </span>
              </div>
              <div className="border-t border-white/10 pt-2 flex justify-between text-sm font-extrabold text-pink-300">
                <span>Total Payable</span>
                <span>₹{checkoutPlan.price_inr.toLocaleString('en-IN')}</span>
              </div>
            </div>

            {!gatewayConfig.razorpayConfigured && (
              <div className="mt-4">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-pink-200/80 mb-2">
                  Simulated Payment Method
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'upi', label: 'UPI' },
                    { id: 'card', label: 'Card' },
                    { id: 'netbanking', label: 'NetBanking' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`rounded-xl border py-2 text-xs font-bold transition-all ${
                        paymentMethod === m.id
                          ? 'border-pink-400 btn-3d-pink text-white'
                          : 'border-white/15 bg-white/5 text-slate-300 hover:border-pink-400/50'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                disabled={processing}
                onClick={() => setCheckoutPlan(null)}
                className="flex-1 rounded-full border border-white/15 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={handleConfirmPayment}
                className="flex-1 rounded-full btn-3d-pink py-2.5 text-xs font-bold text-white flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                {processing
                  ? 'Activating...'
                  : gatewayConfig.razorpayConfigured
                  ? `Pay ₹${checkoutPlan.price_inr}`
                  : `Confirm & Pay ₹${checkoutPlan.price_inr}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
