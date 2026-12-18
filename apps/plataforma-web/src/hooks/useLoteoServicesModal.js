// Guarda servicios en la misma caché que usa el inventario.
import { useState } from 'react';
import { patchLoteo } from '../api/loteos';
import { useOptimisticMutation } from './useOptimisticMutation';

/**
 * Maneja el modal de "servicios del loteo" (agua, luz, gas, etc.): abrir con
 * el estado actual, guardar la lista completa como PATCH de `services`.
 */
export function useLoteoServicesModal({ apiFetch, orgId, addToast, loteOwnerId, addActivity }) {
  const [servicesModalOpen, setServicesModalOpen] = useState(false);
  const [servicesLoteo, setServicesLoteo] = useState(null);
  const { isUpdating, submit } = useOptimisticMutation({
    orgId,
    section: 'loteos',
    activeId: servicesLoteo?.id,
    mutationFn: ({ id, services }) => patchLoteo({ apiFetch, id, body: { services }, loteOwnerId, addActivity }),
    getUpdates: ({ services }) => ({ services }),
    onSuccess: () => addToast('Servicios actualizados.', 'success'),
    onError: error => addToast(`No se pudieron guardar los servicios. ${error.message}`, 'error'),
  });

  const openServicesModal = (loteo) => {
    setServicesLoteo(loteo);
    setServicesModalOpen(true);
  };

  const closeServicesModal = () => {
    setServicesModalOpen(false);
    setServicesLoteo(null);
  };

  const submitServices = (services) => {
    if (!servicesLoteo) return;
    // El bloqueo por loteo evita solapar servicios con la edición general.
    if (submit({ id: servicesLoteo.id, services })) closeServicesModal();
  };

  return {
    servicesModalOpen,
    servicesLoteo,
    servicesLoading: isUpdating,
    openServicesModal,
    closeServicesModal,
    submitServices,
  };
}
