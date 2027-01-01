/**
 * ============================================================================
 * AutomateMind Voice Platform - Client API & WebSocket Configuration
 * ============================================================================
 *
 * Purpose:
 *   1. Routes relative `/api/...` calls to `VITE_API_URL` in decoupled cloud mode
 *      (e.g., Firebase Hosting SPA -> Cloud Run API/WebSocket backend).
 *   2. Automatically attaches the signed-in admin's Firebase ID token as
 *      `Authorization: Bearer <idToken>` on all protected `/api/*` requests.
 *   3. Exports `apiFetch()` directly instead of mutating `window.fetch`, which
 *      avoids `TypeError: Cannot set property fetch of #<Window> which has only a getter`
 *      in sandboxed iframe / browser environments.
 *
 * Architecture Role: Client Network Gateway Adapter (Infrastructure Layer)
 */

// Base HTTP URL of the backend server (empty string in unified mode, URL in decoupled mode)
export const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

// Base WebSocket endpoint URL
export const WS_BASE_URL = import.meta.env.VITE_WS_URL
  ? import.meta.env.VITE_WS_URL.replace(/\/+$/, '')
  : (API_BASE_URL
      ? API_BASE_URL.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:')
      : (typeof window !== 'undefined'
          ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`
          : ''));

// Registered async provider returning the current Firebase ID token (or null)
let authTokenProvider = null;

/**
 * Registers the Firebase ID token getter invoked by `apiFetch`.
 * @param {(() => Promise<string | null>) | null} provider
 */
export function setAuthTokenProvider(provider) {
  authTokenProvider = typeof provider === 'function' ? provider : null;
}

/**
 * Public endpoints that intentionally do NOT require an admin Bearer token.
 */
export function isPublicApiPath(path = '') {
  const clean = path.split('?')[0];
  return (
    clean === '/api/health' ||
    clean === '/api/session/token' ||
    clean === '/api/sessions/token' ||
    clean === '/api/session' ||
    clean === '/api/sessions' ||
    /^\/api\/sites\/[^/]+\/public(-config)?$/.test(clean)
  );
}

/**
 * Normalizes an API path with the configured API_BASE_URL.
 * @param {string} path - e.g. '/api/sites' or 'api/health'
 * @returns {string} Fully qualified or normalized URL
 */
export function apiUrl(path = '') {
  if (!path) return API_BASE_URL || '/';
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${cleanPath}` : cleanPath;
}

/**
 * Normalizes a WebSocket URL.
 * @param {string} path - e.g. '/ws/live'
 * @returns {string} Fully qualified WebSocket URL
 */
export function wsUrl(path = '') {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${WS_BASE_URL}${cleanPath}`;
}

/**
 * Helper to explicitly read the current admin Bearer token (used by diagnostics).
 */
export async function getActiveAuthToken() {
  if (!authTokenProvider) return null;
  try {
    return await authTokenProvider();
  } catch {
    return null;
  }
}

/**
 * Authenticated, CORS-decoupled fetch wrapper.
 * Safe in all environments where `window.fetch` is a read-only getter.
 *
 * @param {string | URL | Request} input
 * @param {RequestInit} [init]
 * @returns {Promise<Response>}
 */
export async function apiFetch(input, init) {
  const nativeFetch = globalThis.fetch.bind(globalThis);
  const isStringInput = typeof input === 'string';
  const isRelativeApi = isStringInput && input.startsWith('/api/');
  const isConfiguredApi =
    isStringInput && API_BASE_URL && input.startsWith(`${API_BASE_URL}/api/`);

  if (!isRelativeApi && !isConfiguredApi) {
    return nativeFetch(input, init);
  }

  const relativePath = isRelativeApi ? input : input.slice(API_BASE_URL.length);
  const targetUrl = isRelativeApi && API_BASE_URL ? `${API_BASE_URL}${input}` : input;
  const nextInit = { ...(init || {}) };

  if (!isPublicApiPath(relativePath) && authTokenProvider) {
    try {
      const token = await authTokenProvider();
      if (token) {
        const headers = new Headers(nextInit.headers || {});
        if (!headers.has('Authorization')) {
          headers.set('Authorization', `Bearer ${token}`);
        }
        nextInit.headers = headers;
      }
    } catch {
      // Proceed without token so server returns explicit 401
    }
  }

  return nativeFetch(targetUrl, nextInit);
}
