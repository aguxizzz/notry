// Loads the project's simulator config (rates, plans, lots, plan image, contact) through
// TanStack Query, so a failed load retries by itself and the config can be refreshed on demand.
import { useQuery } from '@tanstack/react-query';
import { fetchSimulatorConfig, fetchSimulatorConfigBySlug } from '../api/simulator.js';
import { queryKeys } from '../queryClient.js';

/** The slug wins over the deploy's fixed project id. Without either, the query stays idle. */
export function useSimulatorConfig({ projectSlug, projectId }) {
  return useQuery({
    queryKey: queryKeys.config(projectSlug ?? projectId),
    queryFn: ({ signal }) => (projectSlug
      ? fetchSimulatorConfigBySlug(projectSlug, { signal })
      : fetchSimulatorConfig(projectId, { signal })),
    enabled: Boolean(projectSlug || projectId),
  });
}
