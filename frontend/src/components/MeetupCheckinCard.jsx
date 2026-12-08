import { useState } from 'react';
import { CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function MeetupCheckinCard({ booking, counterpartyName, onVerified }) {
  const [pinInput, setPinInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (!booking || !['accepted', 'completed'].includes(booking.status)) {
    return null;
  }

  if (booking.payment_status !== 'paid') {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-amber-600 shrink-0" />
        <span>
          <strong>Rapido-Style Safety Check-in:</strong> 2-way Meetup Safety PINs unlock automatically as soon as booking payment is completed.
        </span>
      </div>
    );
  }

  const handleVerify = async (e) => {
    e.preventDefault();
    if (!pinInput.trim()) return;
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const res = await apiRequest(`/bookings/${booking.id}/verify-checkin`, {
        method: 'POST',
        body: { code: pinInput.trim() },
      });
      setNotice(res.message || 'Safety code verified!');
      setPinInput('');
      if (onVerified) onVerified(res);
    } catch (err) {
      setError(err.message || 'Verification failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${
        booking.mutual_checkin_verified
          ? 'border-emerald-300 bg-emerald-50/70'
          : 'border-slate-200 bg-slate-50/80'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck
            className={`h-4 w-4 ${
              booking.mutual_checkin_verified ? 'text-emerald-600' : 'text-rose-600'
            }`}
          />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
            In-Person Meetup Safety Verification (2-Way PIN)
          </span>
        </div>
        {booking.mutual_checkin_verified ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-0.5 text-[11px] font-bold text-white">
            <CheckCircle2 className="h-3.5 w-3.5" /> Mutually Verified In Person
          </span>
        ) : (
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
            Share & Enter PIN When You Meet
          </span>
        )}
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-100/80 px-3 py-2 text-xs font-medium text-emerald-900">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* 1. User's own PIN to tell the other person verbally at meetup */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Your Safety PIN
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                booking.my_checkin_verified_by_partner
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {booking.my_checkin_verified_by_partner
                ? `Verified by ${counterpartyName} ✓`
                : `Waiting for ${counterpartyName}`}
            </span>
          </div>
          <p className="font-mono text-2xl font-extrabold tracking-[0.3em] text-slate-900">
            {booking.my_checkin_otp || '—'}
          </p>
          <p className="text-[11px] text-slate-500">
            Tell this code to <strong>{counterpartyName}</strong> after you meet so they can confirm it is you.
          </p>
        </div>

        {/* 2. Input box to enter the other person's PIN */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Verify {counterpartyName}
            </span>
            {booking.partner_verified_by_me && (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                Verified ✓
              </span>
            )}
          </div>

          {booking.partner_verified_by_me ? (
            <p className="text-xs font-medium text-emerald-700 pt-1">
              You confirmed <strong>{counterpartyName}</strong>'s safety PIN in person.
            </p>
          ) : booking.status === 'accepted' ? (
            <form onSubmit={handleVerify} className="flex gap-2 pt-0.5">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                placeholder={`Enter ${counterpartyName}'s PIN`}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/[^\d]/g, ''))}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono tracking-widest focus:border-rose-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting || pinInput.length < 4}
                className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-600 disabled:opacity-50"
              >
                {submitting ? 'Checking...' : 'Verify PIN'}
              </button>
            </form>
          ) : (
            <p className="text-xs text-slate-500">Booking marked completed.</p>
          )}
        </div>
      </div>
    </div>
  );
}
