import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { KeyRound, Mail, ShieldCheck, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, setToken } from '../api/client';
import { supabase } from '../lib/supabase';

function computeClientAge(dobStr) {
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return null;
  return Math.floor((Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
}

export function LoginPage() {
  const { login, refreshMe } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loginMode, setLoginMode] = useState('password'); // 'password' | 'otp'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setTimeout(() => setOtpCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [otpCooldown]);

  const navigateAfterLogin = (userObj) => {
    const from = location.state?.from;
    if (from) navigate(from, { replace: true });
    else if (userObj?.role === 'admin') navigate('/admin', { replace: true });
    else if (userObj?.role === 'companion') navigate('/partner-dashboard', { replace: true });
    else navigate('/dashboard', { replace: true });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setLoading(true);
    try {
      if (loginMode === 'password') {
        const res = await login(email, password);
        navigateAfterLogin(res.user);
      } else {
        if (!supabase) throw new Error('Supabase Auth is not configured');
        const cleanEmail = email.trim().toLowerCase();
        const { data, error: otpErr } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: otp.trim(),
          type: 'email',
        });
        if (otpErr) throw new Error(otpErr.message);
        setToken(data.session?.access_token || null);
        const hydrated = await refreshMe(data.session);
        navigateAfterLogin(hydrated);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSendLoginOtp = async () => {
    setError('');
    setStatusMsg('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Please enter your registered email address first.');
      return;
    }
    try {
      if (!supabase) throw new Error('Supabase Auth is not configured');
      const { error: sendErr } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { shouldCreateUser: false },
      });
      if (sendErr) throw new Error(sendErr.message);
      setStatusMsg(`A sign-in code / magic link has been sent to ${cleanEmail}.`);
      setOtpSent(true);
      setOtpCooldown(60);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-[82vh] flex items-center justify-center spotlight-plum px-4 py-12">
      <div className="w-full max-w-md rounded-3xl glass-card-dark border border-pink-500/25 p-8 shadow-2xl animate-pop-3d text-white">
        <h1 className="font-display text-2xl font-extrabold text-white">Welcome back</h1>
        <p className="mt-1 text-sm text-slate-300">Sign in to manage bookings, subscriptions, KYC, and chat.</p>

        {/* Password / Email OTP Toggle */}
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-white/5 p-1 border border-white/10">
          <button
            type="button"
            onClick={() => {
              setLoginMode('password');
              setError('');
              setStatusMsg('');
            }}
            className={`rounded-xl py-2 text-xs font-bold transition-colors ${
              loginMode === 'password' ? 'btn-3d-pink text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Password Login
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginMode('otp');
              setError('');
              setStatusMsg('');
            }}
            className={`rounded-xl py-2 text-xs font-bold transition-colors ${
              loginMode === 'otp' ? 'btn-3d-pink text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Email OTP Login
          </button>
        </div>

        {statusMsg && (
          <div className="mt-4 rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
            {statusMsg}
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-xl bg-rose-500/15 border border-rose-400/35 px-3.5 py-2.5 text-xs font-medium text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-pink-200/80 mb-1">Email Address</label>
            <div className="flex gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="flex-1 rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus:border-pink-400 focus:outline-none"
              />
              {loginMode === 'otp' && (
                <button
                  type="button"
                  disabled={otpCooldown > 0}
                  onClick={handleSendLoginOtp}
                  className="rounded-2xl btn-3d-pink px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50 shrink-0"
                >
                  {otpCooldown > 0 ? `${otpCooldown}s` : otpSent ? 'Resend' : 'Send Code'}
                </button>
              )}
            </div>
          </div>

          {loginMode === 'password' ? (
            <div>
              <label className="block text-xs font-semibold text-pink-200/80 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus:border-pink-400 focus:outline-none"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-pink-200/80 mb-1">Email Verification Code</label>
              <input
                type="text"
                required
                maxLength={8}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Enter code from email"
                className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white tracking-widest font-bold placeholder-slate-400 focus:border-pink-400 focus:outline-none"
              />
            </div>
          )}

          <div className="flex items-center justify-between text-xs">
            <Link to="/forgot-password" className="font-semibold text-pink-400 hover:underline">
              Forgot password?
            </Link>
            <Link to="/register" className="font-semibold text-slate-200 hover:underline">
              Create account
            </Link>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full btn-3d-pink py-3 text-sm font-bold text-white disabled:opacity-60"
          >
            {loading ? 'Signing in...' : loginMode === 'otp' ? 'Verify Code & Sign In' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    dob: '',
    gender: 'male',
    city: 'New Delhi',
    over18: false,
  });
  const [profilePicture, setProfilePicture] = useState(null);

  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');

    if (!form.over18) {
      setError('You must confirm you are 18+ to join Find Me.');
      return;
    }
    const age = computeClientAge(form.dob);
    if (age === null || age < 18) {
      setError('Strict 18+ requirement: You must be at least 18 years old to register.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    const fd = new FormData();
    fd.append('name', form.name.trim());
    fd.append('email', form.email.trim().toLowerCase());
    if (form.phone.trim()) fd.append('phone', form.phone.trim());
    fd.append('password', form.password);
    fd.append('confirmPassword', form.confirmPassword);
    fd.append('dob', form.dob);
    fd.append('gender', form.gender);
    fd.append('city', form.city.trim());
    if (profilePicture) fd.append('profilePicture', profilePicture);

    setLoading(true);
    try {
      const res = await register(fd);
      if (res.requiresEmailConfirmation) {
        setStatusMsg(res.message);
      } else {
        navigate('/dashboard?tab=subscription', { replace: true });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center spotlight-plum px-4 py-12">
      <div className="w-full max-w-2xl rounded-3xl glass-card-dark border border-pink-500/25 p-6 sm:p-8 shadow-2xl animate-pop-3d text-white">
        <span className="text-xs font-bold uppercase tracking-widest text-pink-400">
          Step 1 of 3 • Supabase Verified Registration
        </span>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-white">
          Create your Find Me account
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Sign up with your email and password, then select a subscription plan and complete KYC.
        </p>

        {statusMsg && (
          <div className="mt-4 rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
            {statusMsg}
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-xl bg-rose-500/15 border border-rose-400/35 px-3.5 py-2.5 text-xs font-medium text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {/* Full Name & DOB */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-pink-200/80 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-pink-200/80 mb-1">Date of Birth (18+) *</label>
              <input
                type="date"
                required
                value={form.dob}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
                className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
          </div>

          {/* Email & Mobile Number */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-pink-200/80 mb-1 flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-pink-400" /> Email Address *
              </label>
              <input
                type="email"
                required
                placeholder="you@gmail.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-pink-200/80 mb-1">Mobile Number (optional)</label>
              <input
                type="tel"
                placeholder="+919876543210"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
          </div>

          {/* Gender, City, Passwords, Profile Picture */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-pink-200/80 mb-1">Gender *</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="non-binary">Non-binary</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-pink-200/80 mb-1">City *</label>
              <input
                type="text"
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-pink-200/80 mb-1">Password (min 6 chars) *</label>
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-pink-200/80 mb-1">Confirm Password *</label>
              <input
                type="password"
                required
                minLength={6}
                value={form.confirmPassword}
                onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
          </div>

          <label className="flex items-center justify-between rounded-2xl border border-dashed border-white/20 bg-white/5 px-4 py-3 cursor-pointer hover:border-pink-400">
            <span className="text-xs font-semibold text-slate-200 flex items-center gap-2">
              <Upload className="h-4 w-4 text-pink-400" />
              {profilePicture ? profilePicture.name : 'Upload Profile Picture (JPG/PNG/WEBP)'}
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setProfilePicture(e.target.files[0])}
              className="hidden"
            />
          </label>

          <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={form.over18}
              onChange={(e) => setForm({ ...form, over18: e.target.checked })}
              className="mt-0.5 rounded border-white/30 text-pink-500"
            />
            <span>I confirm I am 18+ years old and agree to strictly platonic public-place companionship rules.</span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full btn-3d-pink py-3.5 text-sm font-bold text-white disabled:opacity-60"
          >
            {loading ? 'Creating account...' : 'Create Account & Continue'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-300">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-pink-400 hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}

export function VerifyAccountPage() {
  const { user, refreshMe } = useAuth();
  const navigate = useNavigate();
  const [emailOtp, setEmailOtp] = useState('');
  const [phoneOtp, setPhoneOtp] = useState('');
  const [emailCooldown, setEmailCooldown] = useState(0);
  const [phoneCooldown, setPhoneCooldown] = useState(0);
  const [sendingChannel, setSendingChannel] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (emailCooldown <= 0) return;
    const t = setTimeout(() => setEmailCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [emailCooldown]);

  useEffect(() => {
    if (phoneCooldown <= 0) return;
    const t = setTimeout(() => setPhoneCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [phoneCooldown]);

  const sendOtp = async (channel) => {
    if (sendingChannel) return;
    setErr('');
    setMsg('');
    setSendingChannel(channel);
    const target = channel === 'email' ? user?.email : user?.phone;
    try {
      const res = await apiRequest('/auth/otp/send', {
        method: 'POST',
        body: { target, channel, purpose: 'verify', name: user?.name },
      });
      setMsg(
        channel === 'email'
          ? `${res.message} If you don't see it in Primary Inbox within 30 seconds, check Spam, Promotions, or Updates.`
          : res.message
      );
      if (channel === 'email') setEmailCooldown(60);
      else setPhoneCooldown(60);
    } catch (error) {
      setErr(error.message);
    } finally {
      setSendingChannel('');
    }
  };

  const verifyOtp = async (channel) => {
    setErr('');
    setMsg('');
    const target = channel === 'email' ? user?.email : user?.phone;
    const otp = channel === 'email' ? emailOtp : phoneOtp;
    try {
      const res = await apiRequest('/auth/otp/verify', {
        method: 'POST',
        body: { target, channel, purpose: 'verify', otp },
      });
      await refreshMe();
      setMsg(res.message);
    } catch (error) {
      setErr(error.message);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center spotlight-plum px-4 py-12">
      <div className="w-full max-w-lg rounded-3xl glass-card-dark border border-pink-500/25 p-8 shadow-2xl text-white space-y-5">
        <ShieldCheck className="h-10 w-10 text-pink-400" />
        <div>
          <h1 className="font-display text-2xl font-extrabold text-white">Verify Email & Mobile Number</h1>
          <p className="mt-1 text-sm text-slate-300">
            Real 6-digit OTPs are sent to your email inbox and mobile number (valid 5 minutes).
          </p>
        </div>

        {msg && <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/30 px-3.5 py-2.5 text-xs text-emerald-200">{msg}</div>}
        {err && <div className="rounded-xl bg-rose-500/15 border border-rose-400/30 px-3.5 py-2.5 text-xs text-rose-200">{err}</div>}

        {/* Email OTP */}
        <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
          <div className="flex justify-between items-center text-xs">
            <span className="font-bold text-white">Email: {user?.email}</span>
            <span className={user?.is_email_verified ? 'text-emerald-400 font-bold' : 'text-amber-300'}>
              {user?.is_email_verified ? 'Verified' : 'Unverified'}
            </span>
          </div>
          {!user?.is_email_verified && (
            <>
              <button
                type="button"
                disabled={emailCooldown > 0 || sendingChannel === 'email'}
                onClick={() => sendOtp('email')}
                className="rounded-xl btn-3d-pink px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {sendingChannel === 'email'
                  ? 'Sending Email OTP...'
                  : emailCooldown > 0
                    ? `Resend in ${emailCooldown}s`
                    : 'Send Email OTP'}
              </button>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  placeholder="6-digit Email OTP"
                  value={emailOtp}
                  onChange={(e) => setEmailOtp(e.target.value)}
                  className="flex-1 rounded-xl border border-white/15 bg-[#1a0b17] px-3 py-2 text-sm text-white"
                />
                <button type="button" onClick={() => verifyOtp('email')} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white">
                  Verify
                </button>
              </div>
            </>
          )}
        </div>

        {/* Mobile OTP */}
        <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
          <div className="flex justify-between items-center text-xs">
            <span className="font-bold text-white">Mobile: {user?.phone || 'Not set'}</span>
            <span className={user?.is_phone_verified ? 'text-emerald-400 font-bold' : 'text-amber-300'}>
              {user?.is_phone_verified ? 'Verified' : 'Unverified'}
            </span>
          </div>
          {!user?.is_phone_verified && user?.phone && (
            <>
              <button
                type="button"
                disabled={phoneCooldown > 0 || sendingChannel === 'phone'}
                onClick={() => sendOtp('phone')}
                className="rounded-xl btn-3d-pink px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {sendingChannel === 'phone'
                  ? 'Sending SMS OTP...'
                  : phoneCooldown > 0
                    ? `Resend in ${phoneCooldown}s`
                    : 'Send SMS OTP'}
              </button>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  placeholder="6-digit Mobile OTP"
                  value={phoneOtp}
                  onChange={(e) => setPhoneOtp(e.target.value)}
                  className="flex-1 rounded-xl border border-white/15 bg-[#1a0b17] px-3 py-2 text-sm text-white"
                />
                <button type="button" onClick={() => verifyOtp('phone')} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white">
                  Verify
                </button>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="w-full rounded-full border border-white/20 py-2.5 text-xs font-bold text-white hover:bg-white/10"
        >
          Go to Dashboard
        </button>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const { session } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const isResetMode = location.pathname.startsWith('/reset-password') && Boolean(session);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const requestReset = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    setLoading(true);
    try {
      if (!supabase) throw new Error('Supabase Auth is not configured');
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw new Error(error.message);
      setMsg(`Password reset link sent to ${email.trim().toLowerCase()}. Check your inbox.`);
      setCooldown(60);
    } catch (error) {
      setErr(error.message);
    } finally {
      setLoading(false);
    }
  };

  const confirmReset = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (newPassword.length < 6) {
      setErr('Password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErr('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      if (!supabase) throw new Error('Supabase Auth is not configured');
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);
      setMsg('Password updated successfully! Redirecting to login...');
      setTimeout(() => navigate('/login'), 1200);
    } catch (error) {
      setErr(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center spotlight-plum px-4 py-12">
      <div className="w-full max-w-md rounded-3xl glass-card-dark border border-pink-500/25 p-8 shadow-2xl text-white">
        <KeyRound className="h-9 w-9 text-pink-400" />
        <h1 className="mt-3 font-display text-2xl font-extrabold text-white">
          {isResetMode ? 'Set a New Password' : 'Reset Your Password'}
        </h1>
        <p className="mt-1 text-xs text-slate-300">
          {isResetMode
            ? 'Enter your new password below to update your Supabase account.'
            : 'We will send a password recovery link to your registered email address.'}
        </p>
        {msg && <div className="mt-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 px-3 py-2 text-xs text-emerald-200">{msg}</div>}
        {err && <div className="mt-3 rounded-xl bg-rose-500/15 border border-rose-400/30 px-3 py-2 text-xs text-rose-200">{err}</div>}

        {!isResetMode ? (
          <form onSubmit={requestReset} className="mt-5 space-y-4">
            <input
              type="email"
              required
              placeholder="Enter your registered email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white"
            />
            <button
              type="submit"
              disabled={loading || cooldown > 0}
              className="w-full rounded-full btn-3d-pink py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : loading ? 'Sending...' : 'Send Reset Link'}
            </button>
          </form>
        ) : (
          <form onSubmit={confirmReset} className="mt-5 space-y-4">
            <input
              type="password"
              required
              minLength={6}
              placeholder="New password (min 6 chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-2xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full btn-3d-pink py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              {loading ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
