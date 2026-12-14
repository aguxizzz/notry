// Sets the platform's query defaults and keeps its cache keys in one place.
import { QueryClient } from '@tanstack/react-query';
import { isClientError } from './api';

export const queryKeys = {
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
