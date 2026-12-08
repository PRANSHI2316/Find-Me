import { useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Calendar, Flag, Lock, MapPin, MessageSquare, Send, ShieldAlert, UserX } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function MessagesPage() {
  const { bookingId } = useParams();
  const { user, socket, hasActiveSubscription } = useAuth();
  const [threads, setThreads] = useState([]);
  const [activeBooking, setActiveBooking] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  const loadThreads = async () => {
    const res = await apiRequest('/social/messages/threads');
    setThreads(res.threads || []);
  };

  const loadConversation = async (id) => {
    if (!id) return;
    setError('');
    try {
      const res = await apiRequest(`/social/messages/${id}`);
      setActiveBooking(res.booking);
      setMessages(res.messages || []);
      if (socket) socket.emit('chat:join', id);
      loadThreads();
    } catch (err) {
      setError(err.message);
    }
  };

  const isPaywalled = Boolean(
    user && !['admin', 'companion'].includes(user.role) && !hasActiveSubscription
  );

  useEffect(() => {
    if (!isPaywalled) loadThreads();
  }, [isPaywalled]);

  useEffect(() => {
    if (bookingId && !isPaywalled) loadConversation(bookingId);
  }, [bookingId, isPaywalled]);

  useEffect(() => {
    if (!socket) return;
    const onMsg = (msg) => {
      if (String(msg.booking_id) === String(bookingId)) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
      loadThreads();
    };
    socket.on('chat:message', onMsg);
    return () => socket.off('chat:message', onMsg);
  }, [socket, bookingId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!text.trim() || !bookingId) return;
    try {
      const res = await apiRequest(`/social/messages/${bookingId}`, {
        method: 'POST',
        body: { content: text },
      });
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setText('');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSafetyAction = async (actionType) => {
    if (!activeBooking) return;
    const targetUserId =
      activeBooking.customer_id === user.id ? activeBooking.companion_user_id : activeBooking.customer_id;
    const res = await apiRequest('/social/report-block', {
      method: 'POST',
      body: {
        targetUserId,
        bookingId: activeBooking.id,
        actionType,
        reason: actionType === 'block' ? 'Blocked from chat' : 'Reported from chat',
      },
    });
    setError(res.message);
  };

  if (isPaywalled) {
    return (
      <div className="min-h-screen bg-[#0b050a] text-white flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-lg rounded-3xl glass-card-dark border border-pink-500/30 p-8 text-center shadow-[0_30px_90px_-15px_rgba(255,46,136,0.4)]">
          <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-pink-500/20 border border-pink-400/30 text-pink-300">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-display text-2xl sm:text-3xl font-extrabold text-white">
            Active Subscription Required to Message
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Unlock unlimited companion chat and booking connections with a pass starting at ₹99/day.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/plans"
              state={{ from: bookingId ? `/messages/${bookingId}` : '/messages' }}
              className="rounded-full btn-3d-pink px-6 py-3 text-sm font-bold text-white"
            >
              View Subscription Plans →
            </Link>
            <Link
              to="/explore"
              className="rounded-full border border-white/15 bg-white/5 px-6 py-3 text-sm font-semibold text-slate-200 hover:bg-white/10"
            >
              Browse Companions
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0b050a] text-white">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="font-display text-2xl font-extrabold text-white">Messages</h1>
        <p className="text-xs text-slate-400 mt-1">
          Chat unlocks automatically once a booking request is accepted.
        </p>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-6 min-h-[540px]">
          {/* Thread List */}
          <div className="md:col-span-4 rounded-3xl glass-card-dark p-4 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-pink-400 px-2 pb-1">
              Confirmed Bookings
            </h2>
            {threads.length === 0 ? (
              <p className="p-4 text-xs text-slate-400">
                No active chats yet. Once a companion accepts your booking, your chat appears here.
              </p>
            ) : (
              threads.map((t) => {
                const otherName = t.customer_id === user?.id ? t.companion_name : t.customer_name;
                const active = String(t.booking_id) === String(bookingId);
                return (
                  <Link
                    key={t.booking_id}
                    to={`/messages/${t.booking_id}`}
                    className={`block rounded-2xl p-3 border transition-colors ${
                      active ? 'border-pink-400/50 bg-pink-500/15' : 'border-white/10 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-white">{otherName}</span>
                      {t.unread_count > 0 && (
                        <span className="rounded-full bg-pink-500 px-2 py-0.5 text-[10px] font-bold text-white">
                          {t.unread_count}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-semibold text-pink-400 mt-0.5">{t.activity_name}</p>
                    <p className="text-xs text-slate-400 truncate mt-0.5">{t.last_message || 'Say hello and confirm meeting point'}</p>
                  </Link>
                );
              })
            )}
          </div>

          {/* Chat Pane */}
          <div className="md:col-span-8 flex flex-col rounded-3xl glass-card-dark overflow-hidden">
            {!bookingId || !activeBooking ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-400">
                <MessageSquare className="h-10 w-10 mb-2 text-pink-400" />
                <p className="text-sm font-medium text-slate-300">Select a confirmed booking thread to start chatting</p>
              </div>
            ) : (
              <>
                {/* Booking Summary Header */}
                <div className="border-b border-white/10 bg-black/30 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-display text-sm font-bold text-white">
                      {activeBooking.customer_id === user?.id
                        ? activeBooking.companion_name
                        : activeBooking.customer_name}{' '}
                      <span className="text-xs font-normal text-slate-400">({activeBooking.booking_code})</span>
                    </p>
                    <p className="text-xs text-slate-300 flex flex-wrap items-center gap-3 mt-0.5">
                      <span>
                        <Calendar className="inline h-3 w-3 mr-1 text-pink-400" />
                        {String(activeBooking.booking_date).slice(0, 10)} • {activeBooking.start_time}
                      </span>
                      <span>
                        <MapPin className="inline h-3 w-3 mr-1 text-pink-400" />
                        {activeBooking.public_venue}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSafetyAction('report')}
                      className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:text-pink-400"
                    >
                      <Flag className="inline h-3 w-3 mr-1" /> Report
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSafetyAction('block')}
                      className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:text-rose-400"
                    >
                      <UserX className="inline h-3 w-3 mr-1" /> Block
                    </button>
                  </div>
                </div>

                <div className="bg-amber-500/10 px-4 py-2 text-[11px] text-amber-200 border-b border-amber-400/20 flex items-center gap-2">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  Keep conversations respectful and meet strictly at public venues.
                </div>

                {error && <div className="bg-rose-500/15 px-4 py-2 text-xs text-rose-200">{error}</div>}

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-5 space-y-3 max-h-[380px]">
                  {messages.map((m) => {
                    const mine = m.sender_id === user?.id;
                    return (
                      <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm ${
                            mine ? 'btn-3d-pink text-white' : 'bg-white/10 text-slate-100'
                          }`}
                        >
                          <p>{m.content}</p>
                          <p className={`mt-1 text-[10px] ${mine ? 'text-pink-100' : 'text-slate-400'}`}>
                            {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>

                {/* Input */}
                <form onSubmit={sendMessage} className="border-t border-white/10 p-3 flex gap-2">
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Write a message..."
                    className="flex-1 rounded-full border border-white/15 bg-[#1a0b17] px-4 py-2.5 text-sm text-white placeholder-slate-400 focus:border-pink-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-full btn-3d-pink px-5 py-2.5 text-white"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
