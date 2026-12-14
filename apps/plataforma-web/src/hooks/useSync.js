// Loads the shared platform snapshot and keeps legacy writes in the same org cache.
import { useState } from 'react';
import { useIsMutating, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_BASE } from '../config';
import { queryKeys } from '../queryClient';

const SYNC_INTERVAL = 60_000;
const EMPTY_LIST = [];
const EMPTY_MAP = {};
const EMPTY_SNAPSHOT = {
  lots: EMPTY_LIST, loteos: EMPTY_LIST, prospectos: EMPTY_LIST,
  dashboard: null, clicks: EMPTY_MAP, visorData: EMPTY_MAP, activityLogs: EMPTY_LIST,
};

function mergeRows(previous, incoming, section, shouldKeepLocal) {
  if (incoming === undefined) return previous ?? EMPTY_LIST;
  const previousById = new Map(previous?.map(row => [row.id, row]));
  // Preserve edits that still use the legacy write path until they migrate.
  return (incoming ?? EMPTY_LIST).map(row => {
    const local = previousById.get(row.id);
    return local && shouldKeepLocal(section, row) ? local : row;
  });
}

function mergeSync(previous, response, shouldKeepLocal) {
  // A failed section may be missing from a successful /sync response.
  const clicks = { ...previous?.clicks };
  for (const [id, items] of Object.entries(response.clicks ?? {})) {
    clicks[id] = Array.isArray(items) ? [...items].sort((a, b) => b.clicks - a.clicks) : clicks[id] ?? EMPTY_LIST;
  }
  return {
    synced: true,
    lots: mergeRows(previous?.lots, response.lots?.error ? undefined : response.lots?.data, 'lots', shouldKeepLocal),
    loteos: mergeRows(previous?.loteos, response.loteos?.error ? undefined : response.loteos?.data, 'loteos', shouldKeepLocal),
    prospectos: mergeRows(previous?.prospectos, response.prospectos?.error ? undefined : response.prospectos?.data, 'prospectos', shouldKeepLocal),
    dashboard: response.dashboard?.error || response.dashboard?.data === undefined
      ? previous?.dashboard ?? null
      : response.dashboard.data,
    clicks,
    visorData: { ...previous?.visorData, ...response.visor_data },
    activityLogs: response.activity_logs?.data ?? previous?.activityLogs ?? EMPTY_LIST,
  };
}

export function useSync({ orgId, token, apiFetch, enabled, shouldKeepLocal }) {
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
      return mergeSync(queryClient.getQueryData(queryKey), response, shouldKeepLocal);
    },
    refetchInterval: mutating ? false : SYNC_INTERVAL,
    refetchIntervalInBackground: true,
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
    allProspectosList: data?.prospectos ?? EMPTY_LIST,
    dashboardSummary: data?.dashboard ?? null,
    clicksCache: data?.clicks ?? EMPTY_MAP,
    visorDataCache: data?.visorData ?? EMPTY_MAP,
    activityLogs: data?.activityLogs ?? EMPTY_LIST,
    syncLoading: enabled && !data?.synced && !error,
    syncReady: enabled && Boolean(data?.synced),
    syncError: enabled && error && error !== dismissedError ? error.message || 'Error de conexión' : null,
    clearSyncError: () => setDismissedError(error),
    refresh,
    write,
  };
}
