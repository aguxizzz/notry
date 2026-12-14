import { useState } from 'react';
import { deleteLot } from '../api/lots';
import { handleDeleteProspectConfirm as handleDeleteProspectConfirmService } from '../api/prospects';

export function useConfirmDialogs({ apiFetch, addToast, onSuccess, onRemoveProspect, loteOwnerId, addActivity }) {
  const [confirmDialog, setConfirmDialog] = useState({ open: false, lot: null, loading: false });
  const [deleteProspectDialog, setDeleteProspectDialog] = useState({ open: false, prospect: null, loading: false });

  const openDeleteConfirm = (lot) => {
    setConfirmDialog({ open: true, lot, loading: false });
  };

  const handleDeleteConfirm = async () => {
    const lot = confirmDialog.lot;
    if (!lot) return;
    setConfirmDialog(prev => ({ ...prev, loading: true }));
    try {
      await deleteLot({ apiFetch, lotId: lot.id, lotName: lot.name, loteOwnerId, addActivity });
      addToast(`Lote "${lot.name}" eliminado.`, 'success');
      // Refresh the full snapshot once before closing the confirmation.
      await onSuccess?.();
      setConfirmDialog({ open: false, lot: null, loading: false });
    } catch (err) {
      addToast(err.message, 'error');
      setConfirmDialog(prev => ({ ...prev, loading: false }));
    }
  };

  const openDeleteProspectDialog = (prospect) => {
    setDeleteProspectDialog({ open: true, prospect, loading: false });
  };

  const handleDeleteProspectConfirm = async () => {
    await handleDeleteProspectConfirmService({
      apiFetch,
      deleteProspectDialog,
      addToast,
      setDeleteProspectDialog,
      refreshSync: onSuccess,
      onRemoveProspect,
      loteOwnerId,
      addActivity,
    });
  };

  return {
    confirmDialog,
    deleteProspectDialog,
    openDeleteConfirm,
    handleDeleteConfirm,
    openDeleteProspectDialog,
    handleDeleteProspectConfirm,
    closeConfirmDialog: () => setConfirmDialog({ open: false, lot: null, loading: false }),
    closeDeleteProspectDialog: () => setDeleteProspectDialog({ open: false, prospect: null, loading: false }),
  };
}
