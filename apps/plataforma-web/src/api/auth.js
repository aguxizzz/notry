import { API_BASE } from '../config';

/**
 * Fetches the current user profile using the access token.
 * Uses raw fetch (not apiFetch) since we have the token directly here.
 *
 * @param {string} accessToken - Fresh access token from login
 * @param {number} [timeoutMs] - Abort the request after this many ms (a backend stuck on
 *   its database can hold the request open; without a timeout the caller can be left
 *   waiting indefinitely). Session restore on reload passes a shorter one and retries.
 * @returns {Promise<Object>} User object. On an HTTP error it throws with `status` set,
 *   so the caller can tell a rejected token (401) from a slow or failing server.
 */
export async function fetchCurrentUser(accessToken, timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      method: 'GET',
      headers: {
        accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const error = new Error('Error al obtener perfil');
      error.status = res.status;
      throw error;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resets all app state on logout. This function should be called
 * by App.jsx during the logout action. It does NOT make any API calls.
 */
export async function updateUser({ apiFetch, full_name }) {
  return apiFetch(`${API_BASE}/auth/me`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ full_name }),
  });
}

export async function changePassword({ apiFetch, current_password, new_password }) {
  return apiFetch(`${API_BASE}/auth/me/password`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ current_password, new_password }),
  });
}

