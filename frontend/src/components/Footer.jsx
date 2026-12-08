import { Link } from 'react-router-dom';
import { Infinity as InfinityIcon, ShieldAlert } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-[#080308] text-slate-300 border-t border-white/10">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        {/* Strict Platonic Notice Banner */}
        <div className="mb-12 rounded-2xl border border-pink-500/30 bg-pink-500/10 p-4 sm:p-5 flex items-start gap-3">
          <ShieldAlert className="h-6 w-6 text-pink-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm leading-relaxed text-slate-200">
            <strong className="text-white">18+ Social Companionship Policy:</strong> Find Me is strictly a platonic social companionship platform for adults aged 18+. It is <strong>NOT</strong> a dating, escort, or physical-intimacy service. Solicitation, harassment, or illegal activity results in permanent account bans and reporting where required by law.
          </div>
        </div>

        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-600 text-white shadow-lg shadow-pink-500/30">
                <InfinityIcon className="h-5 w-5" />
              </div>
              <span className="font-display text-xl font-extrabold text-white">
                FIND <span className="text-pink-400">ME</span>
              </span>
            </Link>
            <p className="mt-4 text-sm text-slate-400 leading-relaxed">
              India's social companionship marketplace for coffee dates, cinema nights, shopping trips, weddings, and exploring cities safely together.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Explore</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link to="/rent-a-girlfriend" className="hover:text-pink-400 transition-colors">Find a Girlfriend</Link></li>
              <li><Link to="/rent-a-boyfriend" className="hover:text-pink-400 transition-colors">Find a Boyfriend</Link></li>
              <li><Link to="/city/new-delhi" className="hover:text-pink-400 transition-colors">Companions in New Delhi</Link></li>
              <li><Link to="/city/mumbai" className="hover:text-pink-400 transition-colors">Companions in Mumbai</Link></li>
              <li><Link to="/city/bhopal" className="hover:text-pink-400 transition-colors">Companions in Bhopal</Link></li>
              <li><Link to="/city/indore" className="hover:text-pink-400 transition-colors">Companions in Indore</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Platform</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link to="/how-it-works" className="hover:text-pink-400 transition-colors">How It Works</Link></li>
              <li><Link to="/become-a-partner" className="hover:text-pink-400 transition-colors">Become a Partner</Link></li>
              <li><Link to="/safety" className="hover:text-pink-400 transition-colors">Safety Guidelines</Link></li>
              <li><Link to="/contact" className="hover:text-pink-400 transition-colors">Contact Support</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Legal & Trust</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link to="/terms" className="hover:text-pink-400 transition-colors">Terms of Service</Link></li>
              <li><Link to="/privacy" className="hover:text-pink-400 transition-colors">Privacy Policy</Link></li>
              <li><Link to="/safety" className="hover:text-pink-400 transition-colors">18+ Verification Standards</Link></li>
              <li><Link to="/contact" className="hover:text-pink-400 transition-colors">Report a Concern</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 border-t border-white/10 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} Find Me Social Companionship Technologies. Strictly 18+.</p>
          <p>All meetings must take place in mutually agreed public locations.</p>
        </div>
      </div>
    </footer>
  );
}
