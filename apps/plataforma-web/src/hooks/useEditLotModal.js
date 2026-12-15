// Validates the lot editor and hands accepted changes to the optimistic cache.
import { useEffect, useState } from 'react';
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
  const [photoDetails, setPhotoDetails] = useState({ urls: null, error: false });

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

  useEffect(() => {
    if (!editingLotId || editLotClosing || isUpdating) return;
    // El detalle confirma las fotos y trae la geometría que /sync omite.
    const controller = new AbortController();
    apiFetch(`${API_BASE}/lots/${editingLotId}`, { signal: controller.signal })
      .then(fullLot => {
        if (!controller.signal.aborted) {
          setPhotoDetails({ urls: fullLot.image_urls ?? [], error: false });
          setEditLotHasGeometry(
            (fullLot.coordinates_360?.length > 0) || (fullLot.blueprint_coordinates?.length > 0)
          );
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPhotoDetails(current => current.urls === null ? { ...current, error: true } : current);
        }
      });
    return () => controller.abort();
  }, [apiFetch, editingLotId, editLotClosing, isUpdating]);

  const openEditLotModal = (lot) => {
    // Una lista vacía de /sync ya confirma que no hay fotos. Un snapshot anterior puede omitir el campo.
    const urls = 'image_urls' in lot ? lot.image_urls ?? [] : null;
    setPhotoDetails({ urls, error: false });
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
    setEditLotHasGeometry(false);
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
    editLotPhotos: photoDetails.urls,
    editLotPhotosError: photoDetails.error,
    openEditLotModal,
    closeEditLotModal,
    saveLotFromModal,
  };
}
