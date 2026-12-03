import { OrbitUser } from '../types/orbit';

const TOKEN_KEY = 'orbit_web_token';
const USER_KEY = 'orbit_web_user';
const CUSTOM_API_KEY = 'orbit_web_api_url';

export const PRODUCTION_DEFAULT_API = 'https://orbit-backend-j2rw.onrender.com/api';

export function normalizeApiUrl(raw: string): string {
  const cleaned = raw.trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  const withScheme =
    cleaned.startsWith('http://') || cleaned.startsWith('https://') ? cleaned : `https://${cleaned}`;
  return withScheme.endsWith('/api') ? withScheme : `${withScheme}/api`;
}

export function getApiBaseUrl(): string {
  const override = localStorage.getItem(CUSTOM_API_KEY);
  if (override && override.trim()) {
    return normalizeApiUrl(override);
  }
  const envUrl = (import.meta as any).env?.VITE_API_URL;
  if (envUrl && String(envUrl).trim()) {
    return normalizeApiUrl(String(envUrl));
  }
  // When served directly from Express on Render (non-Vite dev port), same-origin /api also works
  if (
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1' &&
    !window.location.port
  ) {
    return `${window.location.origin}/api`;
  }
  return PRODUCTION_DEFAULT_API;
}

export function getSocketBaseUrl(): string {
  return getApiBaseUrl().replace(/\/api\/?$/, '');
}

export function resolveAssetUrl(url?: string | null): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  const origin = getSocketBaseUrl();
  return `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function setCustomApiUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) {
    localStorage.removeItem(CUSTOM_API_KEY);
    return getApiBaseUrl();
  }
  const normalized = normalizeApiUrl(trimmed);
  localStorage.setItem(CUSTOM_API_KEY, normalized);
  return normalized;
}

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function getStoredUser(): OrbitUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(token: string, user: OrbitUser): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: { method?: string; body?: any; signal?: AbortSignal } = {}
): Promise<T> {
  const { method = 'GET', body, signal } = options;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined && body !== null) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const res = await fetch(`${getApiBaseUrl()}${endpoint}`, {
    method,
    headers,
    body: payload,
    signal,
  });

  if (res.status === 401 && endpoint !== '/auth/login') {
    clearSession();
    window.dispatchEvent(new CustomEvent('orbit:auth-expired'));
  }

  if (res.status === 204 || res.status === 304) {
    return null as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data as T;
}
