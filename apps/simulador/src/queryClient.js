// TanStack Query setup for the simulator, with the same defaults as plataforma-web/src/queryClient.js.
// Cache keys live here so the config query and the future consultation mutation share them.
import { QueryClient } from '@tanstack/react-query';

export const queryKeys = {
  config: (projectRef) => ['simulator-config', projectRef],
};

// A 4xx (unknown slug, project without simulator) won't fix itself by asking again.
function isClientError(error) {
  return error?.status >= 400 && error?.status < 500;
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: (failureCount, error) => failureCount < 3 && !isClientError(error) },
      // Retrying a POST could create the same prospect twice.
      mutations: { retry: 0 },
    },
  });
}
