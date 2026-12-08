import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { API_ORIGIN, apiRequest, getToken, setToken } from '../api/client';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const AuthContext = createContext(null);

function buildFallbackUser(sbUser) {
  if (!sbUser) return null;
  const meta = sbUser.user_metadata || {};
  const email = sbUser.email || '';
  const fallbackName = email ? email.split('@')[0] : 'Find Me User';
  return {
    id: null,
    supabase_uid: sbUser.id,
    name: meta.full_name || meta.name || fallbackName,
    email,
    phone: sbUser.phone || meta.phone || '',
    role: 'customer',
    dob: meta.dob || null,
    gender: meta.gender || null,
    is_email_verified: Boolean(sbUser.email_confirmed_at),
    is_phone_verified: Boolean(sbUser.phone_confirmed_at),
    kyc_status: 'unsubmitted',
    avatar_url: meta.avatar_url || null,
    city: meta.city || '',
    bio: '',
  };
}

function extractSignupFields(payload) {
  if (payload instanceof FormData) {
    return {
      name: String(payload.get('name') || '').trim(),
      email: String(payload.get('email') || '').trim().toLowerCase(),
      password: String(payload.get('password') || ''),
      phone: String(payload.get('phone') || '').trim(),
      dob: String(payload.get('dob') || '').trim(),
      gender: String(payload.get('gender') || '').trim(),
      city: String(payload.get('city') || '').trim(),
      hasProfilePicture: Boolean(payload.get('profilePicture')),
    };
  }
  return {
    name: String(payload?.name || '').trim(),
    email: String(payload?.email || '').trim().toLowerCase(),
    password: String(payload?.password || ''),
    phone: String(payload?.phone || '').trim(),
    dob: String(payload?.dob || '').trim(),
    gender: String(payload?.gender || '').trim(),
    city: String(payload?.city || '').trim(),
    hasProfilePicture: false,
  };
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [user, setUser] = useState(null);
  const [membership, setMembership] = useState(null);
  const [kyc, setKyc] = useState(null);
  const [accessStatus, setAccessStatus] = useState(null);
  const [companionProfile, setCompanionProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [socket, setSocket] = useState(null);

  const clearAppState = useCallback(() => {
    setToken(null);
    setUser(null);
    setMembership(null);
    setKyc(null);
    setAccessStatus(null);
    setCompanionProfile(null);
    setUnreadNotifications(0);
  }, []);

  const refreshMe = useCallback(
    async (explicitSession = undefined) => {
      if (!supabase) {
        clearAppState();
        setSession(null);
        setAuthUser(null);
        setLoading(false);
        return null;
      }

      let activeSession = explicitSession;
      if (activeSession === undefined) {
        const { data } = await supabase.auth.getSession();
        activeSession = data?.session || null;
      }

      setSession(activeSession);
      setAuthUser(activeSession?.user || null);
      setToken(activeSession?.access_token || null);

      if (!activeSession?.access_token || !activeSession?.user) {
        clearAppState();
        setLoading(false);
        return null;
      }

      try {
        const data = await apiRequest('/auth/me');
        setUser(data.user);
        setMembership(data.membership || null);
        setKyc(data.kyc || null);
        setAccessStatus(data.accessStatus || null);
        setCompanionProfile(data.companionProfile || null);
        const notifData = await apiRequest('/social/notifications').catch(() => ({ unreadCount: 0 }));
        setUnreadNotifications(notifData.unreadCount || 0);
        return data.user;
      } catch (err) {
        if (err.status === 401 || err.status === 403) {
          await supabase.auth.signOut().catch(() => {});
          setSession(null);
          setAuthUser(null);
          clearAppState();
          return null;
        }
        // Fallback when Express/Postgres is temporarily unreachable so Supabase session stays active
        const fallback = buildFallbackUser(activeSession.user);
        setUser(fallback);
        return fallback;
      } finally {
        setLoading(false);
      }
    },
    [clearAppState]
  );

  // Restore persisted Supabase session and subscribe to auth state changes
  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        const initialSession = data?.session || null;
        setSession(initialSession);
        setAuthUser(initialSession?.user || null);
        setToken(initialSession?.access_token || null);
        if (!initialSession) {
          clearAppState();
          setLoading(false);
        }
      })
      .catch(() => {
        if (!mounted) return;
        clearAppState();
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession || null);
      setAuthUser(nextSession?.user || null);
      setToken(nextSession?.access_token || null);
      if (!nextSession) {
        clearAppState();
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [clearAppState]);

  // Hydrate backend profile whenever the authenticated Supabase session token changes
  useEffect(() => {
    if (!session?.access_token) return;
    refreshMe(session);
  }, [session?.user?.id, session?.access_token, refreshMe]);

  useEffect(() => {
    const token = session?.access_token || getToken();
    if (!user?.id || !token) {
      if (socket) socket.disconnect();
      setSocket(null);
      return;
    }
    const s = io(API_ORIGIN || '/', { auth: { token }, transports: ['websocket', 'polling'] });
    s.on('notification:new', () => {
      setUnreadNotifications((c) => c + 1);
    });
    setSocket(s);
    return () => s.disconnect();
  }, [user?.id, session?.access_token]);

  const login = async (email, password) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase Auth is not configured in frontend/.env');
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) {
      throw new Error(error.message || 'Invalid email or password');
    }
    setToken(data.session?.access_token || null);
    setSession(data.session || null);
    setAuthUser(data.user || null);
    const hydratedUser = await refreshMe(data.session);
    return {
      session: data.session,
      supabaseUser: data.user,
      user: hydratedUser || buildFallbackUser(data.user),
    };
  };

  const register = async (payload) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase Auth is not configured in frontend/.env');
    }
    const fields = extractSignupFields(payload);
    const { data, error } = await supabase.auth.signUp({
      email: fields.email,
      password: fields.password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: {
          name: fields.name,
          full_name: fields.name,
          phone: fields.phone || undefined,
          dob: fields.dob || undefined,
          gender: fields.gender || undefined,
          city: fields.city || undefined,
        },
      },
    });
    if (error) {
      throw new Error(error.message || 'Failed to create account');
    }

    if (!data.session) {
      return {
        requiresEmailConfirmation: true,
        session: null,
        supabaseUser: data.user,
        user: null,
        message: 'Account created! Please check your email inbox and click the confirmation link to activate your account.',
      };
    }

    setToken(data.session.access_token);
    setSession(data.session);
    setAuthUser(data.user);

    // Sync profile metadata & optional avatar to Express backend
    if (payload instanceof FormData) {
      await apiRequest('/auth/sync', { method: 'POST', body: payload }).catch(() => {});
    } else {
      await apiRequest('/auth/sync', {
        method: 'POST',
        body: {
          name: fields.name,
          phone: fields.phone || undefined,
          dob: fields.dob || undefined,
          gender: fields.gender || undefined,
          city: fields.city || undefined,
        },
      }).catch(() => {});
    }

    const hydratedUser = await refreshMe(data.session);
    return {
      requiresEmailConfirmation: false,
      session: data.session,
      supabaseUser: data.user,
      user: hydratedUser || buildFallbackUser(data.user),
    };
  };

  const logout = async () => {
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setSession(null);
    setAuthUser(null);
    clearAppState();
    if (socket) socket.disconnect();
  };

  const hasActiveSubscription = Boolean(
    user?.role === 'admin' ||
      user?.role === 'companion' ||
      (membership &&
        membership.status === 'active' &&
        new Date(membership.expires_at).getTime() > Date.now())
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        authUser,
        user,
        membership,
        hasActiveSubscription,
        kyc,
        accessStatus,
        companionProfile,
        loading,
        unreadNotifications,
        setUnreadNotifications,
        socket,
        login,
        signIn: login,
        register,
        signUp: register,
        logout,
        signOut: logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
