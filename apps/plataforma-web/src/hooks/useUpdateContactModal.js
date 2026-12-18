// Stages a contact timestamp and optional notes in the shared client list.
import { useState } from 'react';
import { updateLastContact } from '../api/prospects';
import { useOptimisticMutation } from './useOptimisticMutation';

export function useUpdateContactModal({ apiFetch, orgId, addToast, loteOwnerId, addActivity }) {
  const [updateContactModalOpen, setUpdateContactModalOpen] = useState(false);
  const [selectedProspectId, setSelectedProspectId] = useState(null);
  const [selectedProspectName, setSelectedProspectName] = useState(null);
  const [updateContactClosing, setUpdateContactClosing] = useState(false);
  const { isUpdating, submit } = useOptimisticMutation({
    orgId,
    section: 'prospectos',
    activeId: selectedProspectId,
    mutationFn: variables => updateLastContact({ apiFetch, ...variables, loteOwnerId, addActivity }),
    getUpdates: ({ observationNotes }) => ({
      last_contact: new Date().toISOString(),
      ...(observationNotes && { observation_notes: observationNotes }),
    }),
    onSuccess: () => addToast('Último contacto actualizado.', 'success'),
    onError: error => addToast(`No se pudo registrar el contacto. ${error.message}`, 'error'),
  });

  const openUpdateContactModal = (prospectId, prospectName) => {
    setSelectedProspectId(prospectId);
    setSelectedProspectName(prospectName);
    setUpdateContactModalOpen(true);
  };

  const closeUpdateContactModal = () => {
    setUpdateContactClosing(true);
    setTimeout(() => {
      setUpdateContactModalOpen(false);
      setUpdateContactClosing(false);
      setSelectedProspectId(null);
      setSelectedProspectName(null);
    }, 200);
  };

  const handleUpdateContact = (observationNotes) => {
    if (!selectedProspectId || updateContactClosing) return;
    if (submit({ id: selectedProspectId, prospectName: selectedProspectName, observationNotes })) {
      closeUpdateContactModal();
    }
  };

  return {
    updateContactModalOpen,
    updateContactLoading: !updateContactClosing && isUpdating,
    updateContactClosing,
    openUpdateContactModal,
    closeUpdateContactModal,
    handleUpdateContact,
  };
}
