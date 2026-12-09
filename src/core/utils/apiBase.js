/**
 * Normalizes VITE_API_URL whether configured as a bare origin
 * ("https://my-api.onrender.com") or with a trailing "/api"
 * ("https://my-api.onrender.com/api"), falling back cleanly for same-origin
 * proxies or local dev on port 8000.
 */
export function resolveApiUrls() {
  const raw =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_URL === 'string'
      ? import.meta.env.VITE_API_URL.trim()
      : '';

  if (raw) {
    const clean = raw.replace(/\/+$/, '');
    if (clean.endsWith('/api')) {
      return {
        apiBase: clean,
        originBase: clean.slice(0, -4) || (typeof window !== 'undefined' ? window.location.origin : ''),
        invoiceApiBase: `${clean}/v1/invoice`
      };
    }
    return {
      apiBase: `${clean}/api`,
      originBase: clean,
      invoiceApiBase: `${clean}/api/v1/invoice`
    };
  }

  const originBase =
    typeof window !== 'undefined' && window.location
      ? window.location.protocol === 'https:'
        ? window.location.origin
        : `http://${window.location.hostname}:8000`
      : '';

  return {
    apiBase: '/api',
    originBase,
    invoiceApiBase: '/api/v1/invoice'
  };
}

export function getApiBaseUrl() {
  return resolveApiUrls().apiBase;
}

export function getBackendOrigin() {
  return resolveApiUrls().originBase;
}

export function getInvoiceApiBaseUrl() {
  return resolveApiUrls().invoiceApiBase;
}
