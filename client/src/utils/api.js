import { auth } from '../firebase/config';

export const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5000'
).replace(/\/+$/, '');

/**
 * Resolves a backend-relative path (e.g. '/api/health' or '/screenshots/foo.png')
 */
export function apiUrl(path = '') {
  if (!path) return API_BASE_URL;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

/**
 * Returns request headers including Firebase ID token when signed in.
 */
export async function getAuthHeaders(extra = {}, includeJsonContentType = true) {
  const headers = { ...extra };
  if (includeJsonContentType && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  try {
    if (auth && auth.currentUser) {
      const token = await auth.currentUser.getIdToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }
  } catch (_) {}
  return headers;
}

/**
 * Authenticated fetch wrapper against API_BASE_URL.
 */
export async function apiFetch(path, options = {}) {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = await getAuthHeaders(options.headers || {}, !isFormData);
  return fetch(apiUrl(path), {
    ...options,
    headers,
  });
}
