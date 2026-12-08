import { Link } from 'react-router-dom';
import { Lock, X } from 'lucide-react';
import SubscriptionPlansGrid from './SubscriptionPlansGrid';

export default function PaywallModal({
  title = 'Subscription Required to Connect',
  subtitle = 'Choose a pass to unlock booking requests, companion connections, and real-time chat.',
  onClose,
  onSubscribed,
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-4xl rounded-3xl glass-card-dark border border-pink-500/35 p-6 sm:p-8 shadow-[0_30px_90px_-15px_rgba(255,46,136,0.45)] my-8 text-white animate-pop-3d">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-slate-300 hover:bg-pink-500/25 hover:text-white transition-colors"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="inline-flex items-center gap-1.5 rounded-full bg-pink-500/15 border border-pink-400/30 px-3 py-1 text-[11px] font-bold text-pink-300">
          <Lock className="h-3.5 w-3.5" /> Active Pass Required
        </div>

        <h2 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-white">{title}</h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-300">{subtitle}</p>

        <div className="mt-6">
          <SubscriptionPlansGrid
            theme="dark"
            compact
            onSubscribed={(res) => {
              if (onSubscribed) onSubscribed(res);
              onClose();
            }}
          />
        </div>

        <div className="mt-5 flex justify-end">
          <Link
            to="/plans"
            onClick={onClose}
            className="text-xs font-bold text-pink-300 hover:text-pink-200 underline"
          >
            Open Full Subscription Plans Page →
          </Link>
        </div>
      </div>
    </div>
  );
}
