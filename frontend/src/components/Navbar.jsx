import { useState, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  Infinity as InfinityIcon,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api/client';

export default function Navbar() {
  const { user, logout, unreadNotifications } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cityMenuOpen, setCityMenuOpen] = useState(false);
  const [cities, setCities] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    apiRequest('/public/cities')
      .then((d) => setCities(d.cities || []))
      .catch(() => {});
  }, []);

  const linkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors ${
      isActive ? 'text-pink-400' : 'text-slate-300 hover:text-white'
    }`;

  const dashboardPath =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'companion'
      ? '/partner-dashboard'
      : '/dashboard';

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 glass-nav">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        {/* 3D Glowing Brand Logo */}
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500 via-rose-500 to-fuchsia-600 text-white shadow-lg shadow-pink-500/35 ring-1 ring-white/25 group-hover:scale-105 transition-transform">
            <InfinityIcon className="h-5 w-5" />
          </div>
          <div>
            <span className="font-display text-xl font-extrabold tracking-tight text-white">
              FIND <span className="bg-gradient-to-r from-pink-400 to-rose-400 bg-clip-text text-transparent">ME</span>
            </span>
            <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-pink-300/70 -mt-1">
              Social Companions
            </p>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-6">
          <NavLink to="/" className={linkClass}>
            Home
          </NavLink>
          <NavLink to="/rent-a-girlfriend" className={linkClass}>
            Find a Girlfriend
          </NavLink>
          <NavLink to="/rent-a-boyfriend" className={linkClass}>
            Find a Boyfriend
          </NavLink>

          <div
            className="relative"
            onMouseEnter={() => setCityMenuOpen(true)}
            onMouseLeave={() => setCityMenuOpen(false)}
          >
            <button
              type="button"
              onClick={() => navigate('/explore')}
              className="flex items-center gap-1 text-sm font-medium text-slate-300 hover:text-white transition-colors"
            >
              Explore Cities
              <ChevronDown className="h-4 w-4 text-pink-400" />
            </button>
            {cityMenuOpen && (
              <div className="absolute left-0 top-full pt-2 w-72">
                <div className="rounded-2xl glass-card-dark p-3 shadow-2xl animate-pop-3d">
                  <div className="grid grid-cols-2 gap-1.5">
                    {cities.slice(0, 12).map((c) => (
                      <Link
                        key={c.id}
                        to={`/city/${c.slug}`}
                        onClick={() => setCityMenuOpen(false)}
                        className="flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-200 hover:bg-pink-500/20 hover:text-pink-300 transition-colors"
                      >
                        <MapPin className="h-3.5 w-3.5 text-pink-400 shrink-0" />
                        <span className="truncate">{c.name}</span>
                      </Link>
                    ))}
                  </div>
                  <Link
                    to="/explore"
                    onClick={() => setCityMenuOpen(false)}
                    className="mt-2 block rounded-xl bg-white/10 py-2 text-center text-xs font-semibold text-white hover:bg-pink-500/25 transition-colors"
                  >
                    Browse All Companions
                  </Link>
                </div>
              </div>
            )}
          </div>

          <NavLink to="/how-it-works" className={linkClass}>
            How It Works
          </NavLink>
          <NavLink to="/safety" className={linkClass}>
            Safety
          </NavLink>
          <NavLink to="/plans" className={linkClass}>
            Plans
          </NavLink>
        </nav>

        {/* Actions */}
        <div className="hidden lg:flex items-center gap-3">
          {user ? (
            <>
              <Link
                to="/messages"
                className="relative rounded-xl p-2 text-slate-300 hover:bg-white/10 hover:text-pink-400 transition-colors"
                title="Messages"
              >
                <MessageSquare className="h-5 w-5" />
              </Link>
              <Link
                to={dashboardPath}
                className="relative rounded-xl p-2 text-slate-300 hover:bg-white/10 hover:text-pink-400 transition-colors"
                title="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadNotifications > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-pink-500 px-1 text-[10px] font-bold text-white shadow">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </Link>
              <Link
                to={dashboardPath}
                className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-sm font-semibold text-white hover:border-pink-400/50 transition-colors"
              >
                <User className="h-4 w-4 text-pink-400" />
                <span className="max-w-28 truncate">{user.name.split(' ')[0]}</span>
                {user.role === 'admin' && (
                  <span className="rounded-full bg-pink-500/20 border border-pink-400/40 px-2 py-0.5 text-[10px] text-pink-300">
                    Admin
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white"
                title="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="rounded-full border border-pink-400/35 bg-white/5 px-5 py-2 text-sm font-semibold text-white hover:border-pink-400 hover:bg-pink-500/10 transition-all"
            >
              Login
            </Link>
          )}

          {user?.role !== 'companion' && user?.role !== 'admin' && (
            <Link
              to="/become-a-partner"
              className="rounded-full btn-3d-pink px-5 py-2 text-sm font-bold text-white"
            >
              Become a Partner
            </Link>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="lg:hidden rounded-xl p-2 text-slate-200 hover:bg-white/10"
          aria-label="Toggle Menu"
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-white/10 bg-[#120710] px-4 py-4 space-y-2">
          <Link to="/" onClick={() => setMobileOpen(false)} className="block rounded-xl px-3 py-2 text-sm font-medium text-slate-200 hover:bg-pink-500/15">
            Home
          </Link>
          <Link to="/rent-a-girlfriend" onClick={() => setMobileOpen(false)} className="block rounded-xl px-3 py-2 text-sm font-medium text-slate-200 hover:bg-pink-500/15">
            Find a Girlfriend
          </Link>
          <Link to="/rent-a-boyfriend" onClick={() => setMobileOpen(false)} className="block rounded-xl px-3 py-2 text-sm font-medium text-slate-200 hover:bg-pink-500/15">
            Find a Boyfriend
          </Link>
          <Link to="/explore" onClick={() => setMobileOpen(false)} className="block rounded-xl px-3 py-2 text-sm font-medium text-slate-200 hover:bg-pink-500/15">
            Explore Cities
          </Link>
          <Link to="/how-it-works" onClick={() => setMobileOpen(false)} className="block rounded-xl px-3 py-2 text-sm font-medium text-slate-200 hover:bg-pink-500/15">
            How It Works
          </Link>
          <Link to="/safety" onClick={() => setMobileOpen(false)} className="block rounded-xl px-3 py-2 text-sm font-medium text-slate-200 hover:bg-pink-500/15">
            Safety
          </Link>
          <Link to="/plans" onClick={() => setMobileOpen(false)} className="block rounded-xl px-3 py-2 text-sm font-medium text-slate-200 hover:bg-pink-500/15">
            Plans
          </Link>
          <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
            {user ? (
              <>
                <Link to={dashboardPath} onClick={() => setMobileOpen(false)} className="flex items-center justify-center gap-2 rounded-full bg-white/10 px-4 py-2.5 text-sm font-semibold text-white">
                  <User className="h-4 w-4 text-pink-400" /> My Dashboard
                </Link>
                <Link to="/messages" onClick={() => setMobileOpen(false)} className="flex items-center justify-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-sm font-semibold text-slate-200">
                  <MessageSquare className="h-4 w-4 text-pink-400" /> Messages
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                    navigate('/');
                  }}
                  className="rounded-full border border-rose-500/40 px-4 py-2 text-sm font-semibold text-rose-400"
                >
                  Logout
                </button>
              </>
            ) : (
              <Link to="/login" onClick={() => setMobileOpen(false)} className="rounded-full border border-white/20 px-4 py-2.5 text-center text-sm font-semibold text-white">
                Login / Sign Up
              </Link>
            )}
            <Link to="/become-a-partner" onClick={() => setMobileOpen(false)} className="rounded-full btn-3d-pink px-4 py-2.5 text-center text-sm font-bold text-white">
              Become a Partner
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
