import { useState, useEffect, useCallback } from 'react';
import { API_BASE } from '../config';
import { fetchCurrentUser } from '../api/auth';

// Retries for /auth/me on reload. The backend runs against a remote Neon database,
// so a burst of reloads can leave it busy for a few seconds; that is not a bad token.
// Short attempts instead of one long wait: a request stuck on a busy backend rarely
// recovers, a fresh one often does. Worst case ~21 s of loader before the retry screen.
const RESTORE_ATTEMPTS = 3;
const RESTORE_TIMEOUT_MS = 6000;
const RESTORE_RETRY_DELAY_MS = 1000;

// The backend rejects the token itself with 401 (bad or expired) and 400 (inactive user).
// Anything else (timeout, 5xx, network down) says nothing about the session.
function isRejectedToken(error) {
  return error?.status === 401 || error?.status === 400;
}

/**
 * useAuth — encapsulates authentication state and login/logout actions.
 *
 * Usage:
 *   const { token, user, isInitializing, sessionError, retrySession, handleLogin, logout } = useAuth();
 */
export function useAuth() {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);
  // Set when the saved session could not be checked because the server failed;
  // the token is kept so "Reintentar" can restore it without logging in again.
  const [sessionError, setSessionError] = useState(null);

  /** Restores the session saved in localStorage, retrying when the server is slow or down. */
  const restoreSession = useCallback(async () => {
    const savedToken = localStorage.getItem('auth_token');
    if (!savedToken) {
      setIsInitializing(false);
      return;
    }
    setToken(savedToken);
    setSessionError(null);
    setIsInitializing(true);

    for (let attempt = 1; attempt <= RESTORE_ATTEMPTS; attempt++) {
      try {
        setUser(await fetchCurrentUser(savedToken, RESTORE_TIMEOUT_MS));
        break;
      } catch (error) {
        if (isRejectedToken(error)) {
          // Only a real rejection ends the session; the login screen comes next.
          localStorage.removeItem('auth_token');
          setToken(null);
          break;
        }
        if (attempt === RESTORE_ATTEMPTS) {
          setSessionError('No pudimos conectar con el servidor.');
          break;
        }
        await new Promise(r => setTimeout(r, RESTORE_RETRY_DELAY_MS * attempt));
      }
    }
    setIsInitializing(false);
  }, []);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  /**
   * @param {string} email
   * @param {string} password
   * @param {Object} opts - { setLoading, setStatus, setView }
   */
  async function handleLogin(email, password, { setLoading, setStatus, setView }) {
    setLoading(true);
    setStatus(null);

    try {
      const loginRes = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const loginData = await loginRes.json();
      if (!loginRes.ok) {
        let message;
        if (loginRes.status === 401) {
          message = 'Credenciales inválidas. Verificá tu email y contraseña.';
        } else if (loginRes.status === 400 && loginData.detail?.toLowerCase().includes('inactivo')) {
          message = 'Tu cuenta está inactiva. Contactá al administrador para habilitarla.';
        } else {
          message = loginData.detail || 'Error al iniciar sesión. Intentá de nuevo.';
        }
        throw new Error(message);
      }

      const accessToken = loginData.access_token;
      localStorage.setItem('auth_token', accessToken);
      setToken(accessToken);

      const meData = await fetchCurrentUser(accessToken);
      setUser(meData);

      // super_admin opera la misma UI que lote_owner, eligiendo la org activa
      // con el selector del Sidebar (no tiene membership propia).
      if (['super_admin', 'admin', 'lote_owner'].includes(meData.role)) {
        setView('lote_owner');
      } else {
        setStatus({ type: 'error', message: `Rol no reconocido: ${meData.role}` });
      }

      return meData;
    } catch (error) {
      setStatus({ type: 'error', message: error.message });
      console.error(error);
      throw error;
    } finally {
      setLoading(false);
    }
  }

  /**
   * @param {Object} setters - app state setters to reset on logout (auth state is reset internally)
   */
  function logout(setters) {
    const {
      setView,
      setInventoryLots, setInventoryLotsHasMore, setInventorySearch,
      setInventoryStatusFilter, setInventoryTab, setInventoryLoteos,
      setAllProspectosList, setProspectosCategoryFilter,
      setToasts, setClicksCache, setVisorDataCache,
      setAnalyticsCache, setDashboardSummary,
      setOrg, setProjects, setActiveOrgId,
    } = setters;

    localStorage.removeItem('auth_token');
    localStorage.removeItem('owner_sub_view');
    localStorage.removeItem('notry_active_org_id');
    // Auth state is reset via the hook's own setters (closure)
    setToken(null);
    setUser(null);
    setView('login');
    setActiveOrgId?.(null);
    setInventoryLots([]);
    setInventoryLotsHasMore(false);
    setInventorySearch('');
    setInventoryStatusFilter?.('');
    setInventoryTab('lotes');
    setInventoryLoteos([]);
    setAllProspectosList([]);
    setProspectosCategoryFilter('');
    setToasts?.([]);
    setClicksCache?.({});
    setVisorDataCache({});
    setAnalyticsCache?.({});
    setDashboardSummary(null);
    setOrg?.(null);
    setProjects?.([]);
  }

  return { token, user, setUser, isInitializing, sessionError, retrySession: restoreSession, handleLogin, logout };
}
