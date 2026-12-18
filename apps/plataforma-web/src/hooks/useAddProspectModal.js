// Validates new clients and shows them in the table and Kanban while they save.
import { useState } from 'react';
import { createProspect, prospectCreateBody } from '../api/prospects';
import { useOptimisticMutation } from './useOptimisticMutation';

export function useAddProspectModal({ apiFetch, orgId, addToast, loteOwnerId, addActivity }) {
  const [addProspectOpen, setAddProspectOpen] = useState(false);
  const [addProspectError, setAddProspectError] = useState(null);

  const { submit } = useOptimisticMutation({
    orgId,
    section: 'prospectos',
    operation: 'create',
    mutationFn: ({ id, body }) => createProspect({ apiFetch, id, body, loteOwnerId, addActivity }),
    getUpdates: ({ body }) => body,
    onSuccess: () => addToast('Prospecto creado.', 'success'),
    onError: error => addToast(`No se pudo crear el prospecto. ${error.message}`, 'error'),
  });

  const openAddProspectModal = () => {
    setAddProspectOpen(true);
    setAddProspectError(null);
  };

  const closeAddProspectModal = () => setAddProspectOpen(false);

  const validateForm = (formData) => {
    // The API requires a lot. Keep the form open when that selection is missing.
    if (!formData.lote_id) return 'Debes seleccionar un lote';
    if (!formData.category?.trim()) return 'La categoría es requerida';
    if (!formData.email?.trim() && !formData.phone?.trim()) return 'Se requiere al menos un email o teléfono';
    return null;
  };

  const submitAddProspect = (formData) => {
    if (!addProspectOpen) return;
    const validationError = validateForm(formData);
    setAddProspectError(validationError);
    if (validationError) return;

    if (submit({ id: crypto.randomUUID(), body: prospectCreateBody(formData) })) closeAddProspectModal();
  };

  return {
    addProspectOpen,
    addProspectError,
    openAddProspectModal,
    closeAddProspectModal,
    submitAddProspect,
  };
}
