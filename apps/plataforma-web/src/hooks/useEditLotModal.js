// Validates the lot editor and hands accepted changes to the optimistic cache.
import { useState } from 'react';
import { lotPatchBody, patchLot } from '../api/lots';
import { API_BASE } from '../config';
import { validateLotForm } from '../ui/forms/lotFields';
import { useOptimisticMutation } from './useOptimisticMutation';

export function useEditLotModal({ apiFetch, orgId, addToast, loteOwnerId, addActivity }) {
  const [editLotModalOpen, setEditLotModalOpen] = useState(false);
  const [editingLotId, setEditingLotId] = useState(null);
  const [editLotForm, setEditLotForm] = useState({ status: '', price: '', area_m2: '', comments: '' });
  const [editLotError, setEditLotError] = useState(null);
  const [editLotClosing, setEditLotClosing] = useState(false);
  const [editLotOriginalLoteoId, setEditLotOriginalLoteoId] = useState(null);
  const [editLotHasGeometry, setEditLotHasGeometry] = useState(false);

  const { isUpdating, submit } = useOptimisticMutation({
    orgId,
    section: 'lots',
    activeId: editingLotId,
    mutationFn: ({ id, body }) => patchLot({ apiFetch, editingLotId: id, body, loteOwnerId, addActivity }),
    getUpdates: ({ body }, lot, snapshot) => {
      if (!body.loteo_id || body.loteo_id === lot.loteo_id) return body;
      // Keep the table's loteo name in step with the id while the server moves the lot.
      const loteo = snapshot.loteos.find(item => item.id === body.loteo_id);
      return { ...body, loteo_name: loteo?.name ?? null, coordinates_360: null, blueprint_coordinates: null };
    },
    onSuccess: () => addToast('Lote actualizado.', 'success'),
    onError: error => addToast(`No se pudo guardar el lote. ${error.message}`, 'error'),
  });

  const openEditLotModal = (lot) => {
    setEditLotForm({
      name: lot.name || '',
      loteo_id: lot.loteo_id || '',
      status: lot.status || 'available',
      price: lot.price != null ? String(lot.price) : '',
      area_m2: lot.area_m2 != null ? String(lot.area_m2) : '',
      comments: lot.comments || '',
      manzana: lot.manzana || '',
      frente: lot.frente != null ? String(Number(lot.frente)) : '',
      fondo: lot.fondo != null ? String(Number(lot.fondo)) : '',
      orientation: lot.orientation || '',
    });
    setEditLotError(null);
    setEditingLotId(lot.id);
    setEditLotOriginalLoteoId(lot.loteo_id || null);
    // inventoryLots viene de /sync, que usa una proyección liviana sin
    // coordinates_360/blueprint_coordinates (son arrays pesados que no tiene
    // sentido pollear cada 60s). Se pide el detalle completo del lote para
    // saber si tiene geometría dibujada y poder avisar si se pierde al
    // cambiar de loteo.
    setEditLotHasGeometry(false);
    apiFetch(`${API_BASE}/lots/${lot.id}`)
      .then((fullLot) => {
        setEditLotHasGeometry(
          (fullLot.coordinates_360?.length > 0) || (fullLot.blueprint_coordinates?.length > 0)
        );
      })
      .catch(() => {});
    setEditLotModalOpen(true);
  };

  const closeEditLotModal = () => {
    setEditLotClosing(true);
    setTimeout(() => {
      setEditLotModalOpen(false);
      setEditLotClosing(false);
      setEditingLotId(null);
      setEditLotForm({ status: '', price: '', area_m2: '', comments: '' });
      setEditLotOriginalLoteoId(null);
      setEditLotHasGeometry(false);
    }, 200);
  };

  const saveLotFromModal = (e) => {
    e.preventDefault();
    if (editLotClosing || !editingLotId) return;
    setEditLotError(null);

    // En edición el nombre se valida antes que el precio.
    const validationError = validateLotForm(editLotForm, { nameBeforePrice: true });
    if (validationError) {
      setEditLotError(validationError);
      return;
    }

    // La tabla cambia mientras se cierra el modal. Un rechazo llega por toast.
    if (submit({ id: editingLotId, body: lotPatchBody(editLotForm) })) closeEditLotModal();
  };

  const editLotWillLoseGeometry =
    editLotHasGeometry &&
    editLotOriginalLoteoId != null &&
    editLotForm.loteo_id &&
    editLotForm.loteo_id !== editLotOriginalLoteoId;

  return {
    editLotModalOpen,
    editLotForm,
    setEditLotForm,
    editLotLoading: !editLotClosing && isUpdating,
    editLotError,
    editLotClosing,
    editLotWillLoseGeometry,
    openEditLotModal,
    closeEditLotModal,
    saveLotFromModal,
  };
}
