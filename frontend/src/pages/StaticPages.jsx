import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Lock, Mail, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api/client';

export function SafetyPage() {
  return (
    <div className="min-h-screen bg-[#0b050a] text-white">
      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-8">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-pink-400">Trust & Safety</span>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-white">
            Safety Guidelines & Platform Rules
          </h1>
          <p className="mt-3 text-base text-slate-300">
            Find Me is built exclusively for 18+ platonic social companionship. Every user and partner must follow these mandatory rules.
          </p>
        </div>

        <div className="rounded-3xl border border-pink-500/30 bg-pink-500/10 p-6 flex items-start gap-3">
          <ShieldAlert className="h-6 w-6 text-pink-400 shrink-0 mt-0.5" />
          <div className="text-sm text-pink-100 leading-relaxed">
            <strong>Zero Tolerance Policy:</strong> Physical intimacy, escorting, romantic solicitation, sexual services, and illegal activities are strictly prohibited. Any violation leads to permanent suspension and account termination.
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            {
              icon: ShieldCheck,
              title: '18+ Identity Screening',
              text: 'All companion partners submit a Government ID and live selfie before approval. Profiles remain unpublished until reviewed by an administrator.',
            },
            {
              icon: Lock,
              title: 'Public Venues Only',
              text: 'Meet strictly at mutually agreed public spaces such as cafes, malls, multiplexes, restaurants, parks, or formal events. Never share private addresses.',
            },
            {
              icon: CheckCircle2,
              title: 'Chat After Confirmation',
              text: 'Direct messaging only unlocks after a companion accepts your booking request, preventing unsolicited harassment and spam.',
            },
            {
              icon: ShieldAlert,
              title: 'Report & Block Controls',
              text: 'Use the Report or Block button on any profile or chat thread. Blocked users cannot view, message, or book with you.',
            },
          ].map((item) => (
            <div key={item.title} className="rounded-3xl glass-card-dark p-6 card-3d">
              <item.icon className="h-6 w-6 text-pink-400" />
              <h2 className="mt-3 font-display text-lg font-bold text-white">{item.title}</h2>
              <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">{item.text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function HowItWorksPage() {
  return (
    <div className="min-h-screen bg-[#0b050a] text-white">
      <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto">
          <span className="text-xs font-bold uppercase tracking-widest text-pink-400">Step-by-Step Guide</span>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-white">How Find Me Works</h1>
          <p className="mt-3 text-slate-300">From discovering companions in your city to meeting safely at a public cafe or event.</p>
        </div>

        <div className="mt-12 space-y-5">
          {[
            { num: '1', title: 'Create & verify your account', body: 'Register with your name, email, and phone number. Complete email/phone verification for trusted booking access.' },
            { num: '2', title: 'Explore verified companions', body: 'Filter by city, gender, age (18+), activity, interests, and transparent per-activity pricing.' },
            { num: '3', title: 'Choose an activity & public venue', body: 'Select coffee, movie night, shopping, wedding plus-one, or content creation, pick a time slot, and specify a public venue.' },
            { num: '4', title: 'Companion reviews and accepts', body: 'The companion receives an instant notification and accepts or declines based on their schedule. Double-booking is blocked automatically.' },
            { num: '5', title: 'Coordinate via in-app chat & meet safely', body: 'Once accepted, real-time Socket.IO chat unlocks so you can coordinate meeting points and enjoy a memorable social experience.' },
          ].map((s) => (
            <div key={s.num} className="flex items-start gap-5 rounded-3xl glass-card-dark p-6 card-3d">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl btn-3d-pink font-display text-lg font-extrabold text-white">
                {s.num}
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">{s.title}</h2>
                <p className="mt-1 text-sm text-slate-300 leading-relaxed">{s.body}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-10 text-center">
          <Link to="/explore" className="inline-block rounded-full btn-3d-pink px-8 py-3.5 text-sm font-bold text-white">
            Browse Companions Now
          </Link>
        </div>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="min-h-screen bg-[#0b050a] text-white">
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="font-display text-3xl font-extrabold text-white">Terms of Service</h1>
        <p className="mt-4 text-sm text-slate-300 leading-relaxed">
          By using Find Me, you affirm that you are at least 18 years old and agree to engage strictly in lawful, platonic social companionship. Escorting, dating solicitation, physical intimacy, harassment, or off-platform coercion is strictly forbidden.
        </p>
        <h2 className="mt-6 font-display text-xl font-bold text-white">Bookings & Cancellations</h2>
        <p className="mt-2 text-sm text-slate-300 leading-relaxed">
          Customers may cancel pending or accepted requests through their dashboard prior to the meetup. Companions reserve the right to decline any booking request or terminate a public meetup immediately if safety rules are violated.
        </p>
        <h2 className="mt-6 font-display text-xl font-bold text-white">Payments & Fees</h2>
        <p className="mt-2 text-sm text-slate-300 leading-relaxed">
          Activity prices are configured by companions, and applicable platform safety/service fees are displayed transparently prior to booking. Gateway payments are confirmed only after verified Razorpay signature validation.
        </p>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#0b050a] text-white">
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="font-display text-3xl font-extrabold text-white">Privacy Policy</h1>
        <p className="mt-4 text-sm text-slate-300 leading-relaxed">
          Find Me protects your personal contact details. Phone numbers and email addresses are never displayed publicly on companion cards. Identity verification documents (Government ID & live selfie) submitted by partner applicants are accessible strictly to authorized Trust & Safety administrators for 18+ verification.
        </p>
        <p className="mt-4 text-sm text-slate-300 leading-relaxed">
          Passwords are hashed using industry-standard bcrypt, and API access is protected via JWT authentication and role-based access control.
        </p>
      </div>
    </div>
  );
}

export function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest('/public/contact', { method: 'POST', body: form });
      setStatus(res.message);
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b050a] text-white">
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="text-center">
          <Mail className="mx-auto h-9 w-9 text-pink-400" />
          <h1 className="mt-3 font-display text-3xl font-extrabold text-white">Contact Support</h1>
          <p className="mt-2 text-sm text-slate-300">Questions about bookings, safety, or partner onboarding? Write to us.</p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 rounded-3xl glass-card-dark p-6 sm:p-8 space-y-4">
          {status && <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/30 px-4 py-3 text-sm text-emerald-200">{status}</div>}
          {error && <div className="rounded-xl bg-rose-500/15 border border-rose-400/30 px-4 py-3 text-sm text-rose-200">{error}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              required
              placeholder="Your Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rounded-xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white placeholder-slate-400"
            />
            <input
              type="email"
              required
              placeholder="Email Address"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="rounded-xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white placeholder-slate-400"
            />
          </div>
          <input
            type="text"
            required
            placeholder="Subject"
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
            className="w-full rounded-xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white placeholder-slate-400"
          />
          <textarea
            rows={4}
            required
            placeholder="How can we help?"
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            className="w-full rounded-xl border border-white/15 bg-[#1a0b17] px-3.5 py-2.5 text-sm text-white placeholder-slate-400"
          />
          <button type="submit" className="w-full rounded-full btn-3d-pink py-3 text-sm font-bold text-white">
            Send Message
          </button>
        </form>
      </div>
    </div>
  );
}
