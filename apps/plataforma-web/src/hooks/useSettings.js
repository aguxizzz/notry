// Prefetch both settings panels at login. Their forms write to the same
// entries read by the sidebar, sharing dialog and collections screen.
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../queryClient';
import { fetchMyOrg } from '../api/organizations';
import { fetchProjects } from '../api/projects';

const EMPTY = [];

function useSetting(queryKey, fetchData, message, { enabled, apiFetch, addToast }, fallback = null) {
  const client = useQueryClient();
  const { data, isPending, error } = useQuery({
    queryKey, enabled,
    queryFn: ({ signal }) => fetchData({ apiFetch, signal }),
    // Forms update the cache directly. Focus must not replace an unsaved edit.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  useEffect(() => {
    if (enabled && error) addToast(message, 'error');
  }, [enabled, error, addToast, message]);

  const entry = client.getQueryCache().find({ queryKey });
  const write = update => {
    // Late form responses must not recreate a cleared account's cache.
    if (enabled && entry && entry === client.getQueryCache().find({ queryKey })) {
      // A refresh started when returning to an org may still be in flight.
      void client.cancelQueries({ queryKey, exact: true });
      client.setQueryData(queryKey, current =>
        typeof update === 'function' ? update(current ?? fallback) : update
      );
    }
  };
  return [data, enabled && isPending, write];
}

export function useSettings(options) {
  const [org, orgLoading, setOrg] = useSetting(
    queryKeys.organization(options.orgId), fetchMyOrg, 'No se pudo cargar la organización', options,
  );
  const [projects, projectsLoading, setProjects] = useSetting(
    queryKeys.projects(options.orgId), fetchProjects, 'No se pudieron cargar los proyectos', options, EMPTY,
  );
  return { org: org ?? null, orgLoading, setOrg, projects: projects ?? EMPTY, projectsLoading, setProjects };
}
