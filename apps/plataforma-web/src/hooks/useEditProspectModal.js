// Validates the client editor and shares its optimistic row with the board.
import { useState } from 'react';
import { patchProspect, prospectPatchBody } from '../api/prospects';
import { useOptimisticMutation } from './useOptimisticMutation';

export function useEditProspectModal({ apiFetch, orgId, addToast, loteOwnerId, addActivity }) {
  const [editProspectModalOpen, setEditProspectModalOpen] = useState(false);
  const [editingProspectId, setEditingProspectId] = useState(null);
  const [editProspectForm, setEditProspectForm] = useState({
    name: '', email: '', phone: '', category: '', lote_id: '', origin: '',
  });
  const [editProspectError, setEditProspectError] = useState(null);
  const [editProspectClosing, setEditProspectClosing] = useState(false);
  const { isUpdating, submit } = useOptimisticMutation({
    orgId,
    section: 'prospectos',
    activeId: editingProspectId,
    mutationFn: ({ id, body }) => patchProspect({ apiFetch, id, body, loteOwnerId, addActivity }),
    getUpdates: ({ body }) => body,
    onSuccess: () => addToast('Prospecto actualizado.', 'success'),
    onError: error => addToast(`No se pudo guardar el prospecto. ${error.message}`, 'error'),
  });

  const openEditProspectModal = (prospect) => {
    setEditProspectForm({
      name: prospect.name || '',
      email: prospect.email || '',
      phone: prospect.phone || '',
      category: prospect.category || 'primer_contacto',
      lote_id: prospect.lote_id || '',
      origin: prospect.origin || '',
    });
    setEditProspectError(null);
    setEditingProspectId(prospect.id);
    setEditProspectModalOpen(true);
  };

  const closeEditProspectModal = () => {
    setEditProspectClosing(true);
    setTimeout(() => {
      setEditProspectModalOpen(false);
      setEditProspectClosing(false);
      setEditingProspectId(null);
    }, 200);
  };

  const validateForm = (formData) => {
    const hasEmail = formData.email && formData.email.trim() !== '';
    const hasPhone = formData.phone && formData.phone.trim() !== '';

    if (!hasEmail && !hasPhone) {
      return 'Se requiere al menos un email o teléfono';
    }
    return null;
  };

  const saveEditProspect = (e) => {
    e.preventDefault();
    if (editProspectClosing || !editingProspectId) return;
    setEditProspectError(null);

    const validationError = validateForm(editProspectForm);
    if (validationError) {
      setEditProspectError(validationError);
      return;
    }

    if (submit({ id: editingProspectId, body: prospectPatchBody(editProspectForm) })) closeEditProspectModal();
  };
  return {
    editProspectModalOpen,
    editProspectForm,
    setEditProspectForm,
    editProspectLoading: !editProspectClosing && isUpdating,
    editProspectError,
    editProspectClosing,
    openEditProspectModal,
    closeEditProspectModal,
    saveEditProspect,
  };
}
