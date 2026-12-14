import { getErrorMessage } from '../utils/errors';

// Both the fetch wrapper and TanStack Query use the status to skip client errors.
export function isClientError(error) {
  return error?.status >= 400 && error?.status < 500;
}

/**
 * Creates an apiFetch function bound to the current token and logout handler.
 *
 * @param {string} token - Current auth token
 * @param {Function} logout - No-argument logout function (called on 401)
 * @param {string|null} [activeOrgId] - Org que un super_admin eligió operar (sin membership propia).
 *   Se manda como X-Active-Org-Id; el backend lo ignora para cualquier rol que no sea super_admin.
 * @returns {Function} Bound apiFetch(url, opts)
 */
export function createApiFetch(token, logout, activeOrgId) {
  return async function apiFetch(url, opts = {}) {
    const { retries = 3, retryDelay = 500, ...fetchOpts } = opts;
    // An interrupted write may already have reached the server.
    const attempts = (fetchOpts.method ?? 'GET').toUpperCase() === 'GET' ? retries : 1;

    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const res = await fetch(url, {
          ...fetchOpts,
          headers: {
            accept: 'application/json',
            Authorization: `Bearer ${token}`,
            ...(activeOrgId ? { 'X-Active-Org-Id': activeOrgId } : {}),
            ...fetchOpts.headers,
          },
        });
        // A response from an abandoned org view should not run its 401 handler.
        fetchOpts.signal?.throwIfAborted();

        if (res.status === 401) {
          logout();
          throw Object.assign(new Error('Sesión expirada. Inicia sesión nuevamente.'), { status: res.status });
        }

        if (res.ok) {
          const body = await res.text();
          return body ? JSON.parse(body) : null;
        }

        {
          const raw = await res.text();
          let detail;
          try {
            const parsed = JSON.parse(raw);
            detail = parsed.detail ?? parsed.message ?? parsed.error;
          } catch {
            // Some gateways return a non-JSON error body; use the HTTP status.
          }
          throw Object.assign(new Error(getErrorMessage(detail || `HTTP ${res.status}`)), { status: res.status });
        }
      } catch (err) {
        const isAbort = err.name === 'AbortError';
        const isLastAttempt = attempt === attempts;

        if (isAbort || isLastAttempt || isClientError(err)) throw err;

        await new Promise(r => setTimeout(r, retryDelay * Math.pow(2, attempt - 1)));
      }
    }
  };
}
