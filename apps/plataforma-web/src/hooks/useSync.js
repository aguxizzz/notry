// Loads the shared platform snapshot and keeps legacy writes in the same org cache.
import { useState } from 'react';
import { useIsMutating, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_BASE } from '../config';
import { queryKeys } from '../queryClient';
import { cacheSyncReports } from './useReports';

const SYNC_INTERVAL = 60_000;
const EMPTY_LIST = [];
const EMPTY_SNAPSHOT = {
  lots: EMPTY_LIST, loteos: EMPTY_LIST, prospectos: EMPTY_LIST,
  dashboard: null, activityLogs: EMPTY_LIST,
};

function syncRows(section, previous) {
  if (section?.error || section?.data === undefined) return previous ?? EMPTY_LIST;
  return section.data ?? EMPTY_LIST;
}

function mergeSync(previous, response) {
  // A failed section may be missing from a successful /sync response.
  return {
    synced: true,
    lots: syncRows(response.lots, previous?.lots),
    loteos: syncRows(response.loteos, previous?.loteos),
    loteosError: response.loteos?.error,
    prospectos: syncRows(response.prospectos, previous?.prospectos),
    dashboard: response.dashboard?.error || response.dashboard?.data === undefined
      ? previous?.dashboard ?? null
      : response.dashboard.data,
    activityLogs: response.activity_logs?.data ?? previous?.activityLogs ?? EMPTY_LIST,
  };
}

export function useSync({ orgId, token, apiFetch, enabled }) {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.sync(orgId);
  const mutationKey = queryKeys.syncMutation(orgId);
  const mutating = useIsMutating({ mutationKey });
  const [dismissedError, setDismissedError] = useState(null);
  const { data, error } = useQuery({
    queryKey,
    enabled,
    queryFn: async ({ signal }) => {
      // TanStack owns retries for this request and cancels it on scope changes.
      const response = await apiFetch(`${API_BASE}/sync`, { signal, retries: 1 });
      signal.throwIfAborted();
      cacheSyncReports(queryClient, orgId, response);
      return mergeSync(queryClient.getQueryData(queryKey), response);
    },
    refetchInterval: mutating ? false : SYNC_INTERVAL,
    refetchIntervalInBackground: true,
    // Returning to an org mid-write keeps the optimistic snapshot until settlement.
    refetchOnMount: () => !queryClient.isMutating({ mutationKey }),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  // These callbacks can outlive the render that started a legacy API request.
  const isCurrentSession = () => enabled && localStorage.getItem('auth_token') === token;
  const write = (update) => {
    if (!isCurrentSession()) return;
    queryClient.setQueryData(queryKey, current => update(current ?? EMPTY_SNAPSHOT));
  };
  const refresh = () => {
    if (!isCurrentSession() || queryClient.isMutating({ mutationKey })) return;
    return queryClient.refetchQueries({ queryKey, exact: true, type: 'active' });
  };

  return {
    inventoryLots: data?.lots ?? EMPTY_LIST,
    inventoryLoteos: data?.loteos ?? EMPTY_LIST,
    loteosError: !data?.loteos?.length && (data?.loteosError || error?.message),
    allProspectosList: data?.prospectos ?? EMPTY_LIST,
    dashboardSummary: data?.dashboard ?? null,
    activityLogs: data?.activityLogs ?? EMPTY_LIST,
    syncLoading: enabled && !data?.synced && !error,
    syncError: enabled && error && error !== dismissedError ? error.message || 'Error de conexión' : null,
    clearSyncError: () => setDismissedError(error),
    refresh,
    write,
  };
}
