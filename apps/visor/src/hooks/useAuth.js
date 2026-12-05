// Resolves the account and selected organization for the visor's internal list.
import { useCallback, useEffect, useState } from 'react';
import { getMe } from '../api/auth.js';

const ORG_STORAGE_KEY = 'notry_visor_active_org_id';

export function useAuth(isInternalEntry) {
  const [token, setToken] = useState(() => {
    const urlToken = new URLSearchParams(window.location.search).get('token');
    if (urlToken) {
      localStorage.setItem('notry_token', urlToken);
      const params = new URLSearchParams(window.location.search);
      params.delete('token');
      const cleaned = window.location.pathname + (params.toString() ? `?${params.toString()}` : '');
      window.history.replaceState({}, '', cleaned + window.location.hash);
      return urlToken;
    }
    return localStorage.getItem('notry_token');
  });

  // The list must wait for the profile to know whether an organization is required.
  const [user, setUser] = useState(() => token ? undefined : null);
  const [activeOrgId, setActiveOrgIdState] = useState(() => (
    isInternalEntry ? localStorage.getItem(ORG_STORAGE_KEY) : null
  ));

  const setActiveOrgId = useCallback((orgId) => {
    if (orgId) localStorage.setItem(ORG_STORAGE_KEY, orgId);
    else localStorage.removeItem(ORG_STORAGE_KEY);
    setActiveOrgIdState(orgId);
  }, []);

  const handleLogout = useCallback(() => {
    localStorage.removeItem('notry_token');
    setActiveOrgId(null);
    setToken(null);
    setUser(null);
  }, [setActiveOrgId]);

  useEffect(() => {
    // Public links also accept the existing token handoff, but only the list needs a profile.
    if (!isInternalEntry || !token) return;
    let cancelled = false;
    getMe(token)
      .then((data) => { if (!cancelled) setUser(data); })
      .catch(() => { if (!cancelled) handleLogout(); });
    return () => { cancelled = true; };
  }, [isInternalEntry, token, handleLogout]);

  const handleLogin = (newToken) => {
    localStorage.setItem('notry_token', newToken);
    setUser(undefined);
    setToken(newToken);
  };

  return { token, user, activeOrgId, setActiveOrgId, handleLogin, handleLogout };
}
