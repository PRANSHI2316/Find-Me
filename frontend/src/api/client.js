import { supabase } from '../lib/supabase';

export const API_ORIGIN = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
export const API_BASE = `${API_ORIGIN}/api`;

let currentAccessToken = null;

export function getToken() {
  return currentAccessToken;
}

export function setToken(token) {
  currentAccessToken = token || null;
  // Clean up any legacy custom JWT key from older auth sessions
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('plusone_token');
  }
}

export async function resolveAccessToken() {
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const sessionToken = data?.session?.access_token || null;
    currentAccessToken = sessionToken;
    return sessionToken;
  }
  return currentAccessToken;
}

export async function apiRequest(path, options = {}) {
  const token = await resolveAccessToken();
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    body: isFormData ? options.body : options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}
