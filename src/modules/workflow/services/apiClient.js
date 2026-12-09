import axios from 'axios';
import { getBackendOrigin } from '../../../core/utils/apiBase.js';

const backendOrigin = getBackendOrigin();
const API_BASE_URL =
  import.meta.env.VITE_WORKFLOW_API_BASE_URL ||
  (backendOrigin ? `${backendOrigin}/api/workflow/v1` : '/api/workflow/v1');

export const WORKFLOW_SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || backendOrigin || undefined;

let inMemoryAccessToken = null;
let inMemoryCsrfToken = (() => {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('wm_csrf_mem') : null;
  } catch {
    return null;
  }
})();
let inMemoryOrgId = localStorage.getItem('wm_active_org_id') || null;
let onUnauthorizedCallback = null;
let refreshPromise = null;

export function setAuthToken(token) {
  inMemoryAccessToken = token || null;
}

export function getAuthToken() {
  return inMemoryAccessToken;
}

export function setCsrfToken(token) {
  inMemoryCsrfToken = token || null;
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (token) {
        sessionStorage.setItem('wm_csrf_mem', token);
      } else {
        sessionStorage.removeItem('wm_csrf_mem');
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function getCsrfToken() {
  return inMemoryCsrfToken || getCookieValue('wm_csrf');
}

export function resolveWorkflowAssetUrl(url) {
  if (!url || typeof url !== 'string') return url;
  const trimmed = url.trim();
  if (!backendOrigin) return trimmed;
  if (trimmed.startsWith('/api/workflow/')) {
    return `${backendOrigin}${trimmed}`;
  }
  return trimmed;
}

export function setActiveOrganizationHeader(organizationId) {
  inMemoryOrgId = organizationId || null;
  if (organizationId) {
    localStorage.setItem('wm_active_org_id', organizationId);
  } else {
    localStorage.removeItem('wm_active_org_id');
  }
}

export function registerUnauthorizedHandler(handler) {
  onUnauthorizedCallback = handler;
}

export function getCookieValue(name) {
  const cookies = document.cookie ? document.cookie.split(';') : [];
  for (const part of cookies) {
    const idx = part.indexOf('=');
    if (idx > 0 && part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function extractApiError(err, fallback = 'An unexpected error occurred') {
  return (
    err?.response?.data?.error?.message ||
    err?.message ||
    fallback
  );
}

export function extractApiErrorCode(err) {
  return err?.response?.data?.error?.code || null;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  if (inMemoryOrgId) {
    config.headers['X-Organization-Id'] = inMemoryOrgId;
  }
  const csrfToken = getCsrfToken();
  if (csrfToken) {
    config.headers['X-CSRF-Token'] = csrfToken;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const url = originalRequest?.url || '';

    const isAuthLifecycleEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/hydro-sso') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/register-organization');

    if (status === 401 && !originalRequest?._retry && !isAuthLifecycleEndpoint) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = apiClient
            .post('/auth/refresh')
            .then((res) => {
              const payload = res.data?.data;
              if (payload?.csrfToken) setCsrfToken(payload.csrfToken);
              const nextToken = payload?.accessToken;
              if (!nextToken) throw new Error('Refresh returned no access token');
              setAuthToken(nextToken);
              return nextToken;
            })
            .catch(async (refreshErr) => {
              const hydroToken =
                typeof localStorage !== 'undefined' ? localStorage.getItem('adminToken') : null;
              if (!hydroToken) throw refreshErr;
              const ssoRes = await apiClient.post('/auth/hydro-sso', { token: hydroToken });
              const payload = ssoRes.data?.data;
              if (payload?.csrfToken) setCsrfToken(payload.csrfToken);
              const nextToken = payload?.accessToken;
              if (!nextToken) throw refreshErr;
              setAuthToken(nextToken);
              return nextToken;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }
        const nextToken = await refreshPromise;
        originalRequest.headers.Authorization = `Bearer ${nextToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        setAuthToken(null);
        if (onUnauthorizedCallback) {
          onUnauthorizedCallback();
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export async function fetchSystemHealth() {
  const response = await apiClient.get('/health', {
    validateStatus: (status) => status === 200 || status === 503,
  });
  return response.data;
}
