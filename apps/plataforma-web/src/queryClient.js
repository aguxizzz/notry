// Sets the platform's query defaults and keeps its cache keys in one place.
import { QueryClient } from '@tanstack/react-query';
import { isClientError } from './api';

export const queryKeys = {
  contracts: orgId => ['contracts', orgId],
  contractMutation: orgId => ['contract-mutation', orgId],
  // The super-admin selector spans organizations, unlike the active team's data.
  organizations: ['organizations'],
  advisors: orgId => ['advisors', orgId],
  organization: orgId => ['organization', orgId],
  projects: orgId => ['projects', orgId],
  measurements: orgId => ['measurements', orgId],
  clicks: (orgId, id) => [...queryKeys.measurements(orgId), 'clicks', id],
  analytics: (orgId, id) => [...queryKeys.measurements(orgId), 'analytics', id],
  visor: (orgId, id) => ['visor', orgId, id],
  sync: (orgId) => ['sync', orgId],
  syncMutation: (orgId) => ['sync-mutation', orgId],
};

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: (failureCount, error) => failureCount < 3 && !isClientError(error) },
      mutations: { retry: 0 },
    },
  });
}
