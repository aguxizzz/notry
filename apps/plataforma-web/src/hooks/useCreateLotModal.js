import { useState } from 'react';
import { createLot } from '../api/lots';
import { validateLotForm } from '../ui/forms/lotFields';

export function useCreateLotModal({ apiFetch, onSuccess, onAddLot, loteOwnerId, addActivity }) {
  const initialForm = { name: '', price: '', area_m2: '', loteo_id: '', status: 'available', comments: '', manzana: '', frente: '', fondo: '', orientation: '' };
  const [createLotOpen, setCreateLotOpen] = useState(false);
  const [createLotForm, setCreateLotForm] = useState(initialForm);
  const [createLotLoading, setCreateLotLoading] = useState(false);
  const [createLotError, setCreateLotError] = useState(null);

  const openCreateLotModal = () => {
    setCreateLotOpen(true);
    setCreateLotError(null);
    setCreateLotForm(initialForm);
  };

  const closeCreateLotModal = () => {
    setCreateLotOpen(false);
    setCreateLotForm(initialForm);
  };

  const submitCreateLot = async (e) => {
    e.preventDefault();
    setCreateLotError(null);

    // Creation checks the price before the name when both are invalid.
    const validationError = validateLotForm(createLotForm);
    if (validationError) {
      setCreateLotError(validationError);
      return;
    }

    setCreateLotLoading(true);
    try {
      const res = await createLot({
        apiFetch,
        createLotForm,
        loteOwnerId,
        addActivity,
      });
      onAddLot?.(res);
      closeCreateLotModal();
      onSuccess?.();
    } catch (err) {
      setCreateLotError(err.message);
    } finally {
      setCreateLotLoading(false);
    }
  };

  return {
    createLotOpen,
    createLotForm,
    setCreateLotForm,
    createLotLoading,
    createLotError,
    openCreateLotModal,
    closeCreateLotModal,
    submitCreateLot,
  };
}
