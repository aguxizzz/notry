// Moves cards through the same cache as the client editor and contact modal.
import { useMutationState } from '@tanstack/react-query';
import { patchProspect } from '../api/prospects';
import { queryKeys } from '../queryClient';
import { useOptimisticMutation } from './useOptimisticMutation';

export function usePatchProspect({ apiFetch, orgId, addToast, loteOwnerId, addActivity }) {
  const { submit } = useOptimisticMutation({
    orgId,
    section: 'prospectos',
    mutationFn: ({ id, body }) => patchProspect({ apiFetch, id, body, loteOwnerId, addActivity }),
    getUpdates: ({ body }) => body,
    onError: error => addToast(`No se pudo mover el prospecto. ${error.message}`, 'error'),
  });

  // A card already saving an edit cannot start another write to the same row.
  const pendingIds = useMutationState({
    filters: { status: 'pending', mutationKey: [...queryKeys.syncMutation(orgId), 'prospectos'] },
    select: mutation => mutation.state.variables?.id,
  });

  return {
    patchProspect: (id, category) => submit({ id, body: { category } }),
    patchingIds: new Set(pendingIds),
  };
}
