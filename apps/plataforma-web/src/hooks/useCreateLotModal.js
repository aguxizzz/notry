// Builds a validated lot and inserts it in inventory while the POST is pending.
import { useState } from 'react';
import { createLot, lotCreateBody } from '../api/lots';
import { validateLotForm } from '../ui/forms/lotFields';
import { useOptimisticMutation } from './useOptimisticMutation';

const INITIAL_FORM = { name: '', price: '', area_m2: '', loteo_id: '', status: 'available', comments: '', manzana: '', frente: '', fondo: '', orientation: '' };

export function useCreateLotModal({ apiFetch, orgId, addToast, loteOwnerId, addActivity }) {
  const [createLotOpen, setCreateLotOpen] = useState(false);
  const [createLotForm, setCreateLotForm] = useState(INITIAL_FORM);
  const [createLotError, setCreateLotError] = useState(null);

  const { submit } = useOptimisticMutation({
    orgId,
    section: 'lots',
    operation: 'create',
    mutationFn: ({ id, body }) => createLot({ apiFetch, id, body, loteOwnerId, addActivity }),
    getUpdates: ({ body }, _, snapshot) => ({
      ...body,
      // The table and photo gallery expect these fields before /sync returns.
      loteo_name: snapshot?.loteos?.find(loteo => loteo.id === body.loteo_id)?.name ?? null,
      image_urls: body.image_urls ?? [],
      prospect_names: [],
    }),
    onSuccess: () => addToast('Lote creado.', 'success'),
    onError: error => addToast(`No se pudo crear el lote. ${error.message}`, 'error'),
  });

  const openCreateLotModal = () => {
    setCreateLotOpen(true);
    setCreateLotError(null);
    setCreateLotForm(INITIAL_FORM);
  };

  const closeCreateLotModal = () => {
    setCreateLotOpen(false);
    setCreateLotForm(INITIAL_FORM);
  };

  const submitCreateLot = (e) => {
    e.preventDefault();
    if (!createLotOpen) return;
    const validationError = validateLotForm(createLotForm);
    setCreateLotError(validationError);
    if (validationError) return;

    if (submit({ id: crypto.randomUUID(), body: lotCreateBody(createLotForm) })) closeCreateLotModal();
  };
  return {
    createLotOpen,
    createLotForm,
    setCreateLotForm,
    createLotError,
    openCreateLotModal,
    closeCreateLotModal,
    submitCreateLot,
  };
}
