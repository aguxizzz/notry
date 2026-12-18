// Owns the confirmation state for inventory and client deletions.
import { useState } from 'react';
import { deleteLot } from '../api/lots';
import { deleteLoteo } from '../api/loteos';
import { deleteProspect } from '../api/prospects';
import { useOptimisticMutation } from './useOptimisticMutation';

function useDeleteDialog({ orgId, section, label, mutationFn, addToast }) {
  const [entity, setEntity] = useState(null);
  const { isUpdating, submit } = useOptimisticMutation({
    orgId,
    section,
    activeId: entity?.id,
    operation: 'delete',
    mutationFn,
    onSuccess: (_, { name }) => addToast(`${label} "${name}" eliminado.`, 'success'),
    onError: error => addToast(`No se pudo eliminar el ${label.toLowerCase()}. ${error.message}`, 'error'),
  });

  return {
    entity,
    loading: isUpdating,
    open: setEntity,
    close: () => setEntity(null),
    confirm: () => {
      // Close only once the cache accepts the write for this row.
      if (entity && submit({ id: entity.id, name: entity.name })) setEntity(null);
    },
  };
}

export function useConfirmDialogs({ apiFetch, orgId, addToast, loteOwnerId, addActivity }) {
  const apiContext = { apiFetch, loteOwnerId, addActivity };
  return {
    lot: useDeleteDialog({
      orgId, section: 'lots', label: 'Lote', addToast,
      mutationFn: ({ id, name }) => deleteLot({ ...apiContext, lotId: id, lotName: name }),
    }),
    loteo: useDeleteDialog({
      orgId, section: 'loteos', label: 'Loteo', addToast,
      mutationFn: ({ id, name }) => deleteLoteo({ ...apiContext, loteoId: id, loteoName: name }),
    }),
    prospect: useDeleteDialog({
      orgId, section: 'prospectos', label: 'Prospecto', addToast,
      mutationFn: variables => deleteProspect({ ...apiContext, ...variables }),
    }),
  };
}
