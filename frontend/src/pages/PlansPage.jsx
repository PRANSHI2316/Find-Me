import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import SubscriptionPlansGrid from '../components/SubscriptionPlansGrid';
import { useAuth } from '../context/AuthContext';

export default function PlansPage() {
  const { hasActiveSubscription } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const fromPath = location.state?.from;

  return (
    <div className="min-h-screen bg-[#0b050a] text-white">
      <section className="spotlight-plum border-b border-white/10 py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {fromPath && (
            <button
              type="button"
              onClick={() => navigate(fromPath)}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-pink-300 hover:text-pink-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to previous page
            </button>
          )}

          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-400/30 bg-pink-500/10 px-3.5 py-1 text-xs font-bold text-pink-300">
              <ShieldCheck className="h-3.5 w-3.5" /> Membership Passes
            </span>
            <h1 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold text-white">
              Unlock Companion Connections & Real-Time Chat
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-300">
              Choose the plan that fits your schedule—from a 24-hour Daily Pass to our best-value Yearly Plan.
            </p>
          </div>
        </div>
      </section>

      <section className="py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
          <SubscriptionPlansGrid
            theme="dark"
            onSubscribed={() => {
              if (fromPath) {
                setTimeout(() => navigate(fromPath, { replace: true }), 800);
              }
            }}
          />

          {hasActiveSubscription && (
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/explore"
                className="rounded-full btn-3d-pink px-6 py-3 text-xs font-bold text-white"
              >
                Explore & Connect with Companions →
              </Link>
              <Link
                to="/messages"
                className="rounded-full border border-white/20 px-6 py-3 text-xs font-bold text-white hover:bg-white/10"
              >
                Open Messages
              </Link>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
