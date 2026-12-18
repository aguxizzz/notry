// Selection and hover share the same report keys. /sync supplies most clicks
// and blueprints, so only missing reports need individual requests.
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { API_BASE } from '../config';
import { queryKeys } from '../queryClient';

const byClicks = items => [...items].sort((a, b) => b.clicks - a.clicks);

export function cacheSyncReports(client, orgId, response) {
  for (const [id, items] of Object.entries(response.clicks ?? {})) {
    if (Array.isArray(items)) client.setQueryData(queryKeys.clicks(orgId, id), byClicks(items));
  }
  for (const [id, blueprint] of Object.entries(response.visor_data ?? {})) {
    if (blueprint) client.setQueryData(queryKeys.visor(orgId, id), blueprint);
  }
}

export function useReports(apiFetch, orgId, selectedId) {
  const client = useQueryClient();
  const options = id => {
    const report = (key, endpoint) => ({
      queryKey: key(orgId, id),
      staleTime: 60_000,
      queryFn: async ({ signal }) => {
        const data = await apiFetch(`${API_BASE}/loteos/${id}/${endpoint}`, { signal, retries: 1 });
        return endpoint === 'clicks' ? byClicks(data) : data;
      },
    });
    return [
      report(queryKeys.clicks, 'clicks'),
      report(queryKeys.visor, 'visor_data'),
      report(queryKeys.analytics, 'analytics'),
    ];
  };
  const results = useQueries({ queries: selectedId ? options(selectedId) : [] });
  const prefetch = id => {
    for (const query of options(id)) void client.prefetchQuery(query);
  };
  const [clicks, visor, analytics] = results;
  return { clicks, visor, analytics, prefetch };
}
