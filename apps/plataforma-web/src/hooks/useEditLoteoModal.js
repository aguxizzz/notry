// Validates the loteo editor and applies its changes through the shared cache.
import { useState } from 'react';
import { loteoPatchBody, patchLoteo } from '../api/loteos';
import { useOptimisticMutation } from './useOptimisticMutation';

function readRemoteImageDimensions(url) {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

export function useEditLoteoModal({ apiFetch, orgId, addToast, loteOwnerId, addActivity }) {
  const [editLoteoOpen, setEditLoteoOpen] = useState(false);
  const [editLoteoClosing, setEditLoteoClosing] = useState(false);
  const [editingLoteoId, setEditingLoteoId] = useState(null);
  const [editLoteoForm, setEditLoteoForm] = useState({ name: '', slug: '', image_url: '', original_image_url: '', thumbnail_url: '', blueprint_url: '', blueprint_thumbnail_url: '', panorama_width: null, panorama_height: null, previous_panorama_width: null, previous_panorama_height: null, latitude: '', longitude: '', loading_gallery: [], launched: true });
  const [editLoteoError, setEditLoteoError] = useState(null);

  const { isUpdating, submit } = useOptimisticMutation({
    orgId,
    section: 'loteos',
    activeId: editingLoteoId,
    mutationFn: ({ id, body, dimensions }) => patchLoteo({ apiFetch, id, body: { ...body, ...dimensions }, loteOwnerId, addActivity }),
    getUpdates: ({ body }) => body,
    onSuccess: () => addToast('Loteo actualizado.', 'success'),
    onError: error => addToast(`No se pudo guardar el loteo. ${error.message}`, 'error'),
  });

  const openEditLoteoModal = (loteo) => {
    setEditingLoteoId(loteo.id);
    setEditLoteoForm({
      name: loteo.name || '',
      slug: loteo.slug || '',
      image_url: loteo.image_url || '',
      original_image_url: loteo.image_url || '',
      thumbnail_url: loteo.thumbnail_url || '',
      blueprint_url: loteo.blueprint_url || '',
      blueprint_thumbnail_url: loteo.blueprint_thumbnail_url || '',
      panorama_width: loteo.panorama_width ?? null,
      panorama_height: loteo.panorama_height ?? null,
      previous_panorama_width: loteo.panorama_width ?? null,
      previous_panorama_height: loteo.panorama_height ?? null,
      latitude: loteo.latitude ?? '',
      longitude: loteo.longitude ?? '',
      loading_gallery: loteo.loading_gallery ?? [],
      // Older rows may not carry the field yet: treat them as on sale, like the server.
      launched: loteo.launched !== false,
    });
    if (loteo.image_url && (!loteo.panorama_width || !loteo.panorama_height)) {
      readRemoteImageDimensions(loteo.image_url).then((dimensions) => {
        if (!dimensions) return;
        setEditLoteoForm((current) => current.original_image_url === loteo.image_url
          ? {
              ...current,
              previous_panorama_width: dimensions.width,
              previous_panorama_height: dimensions.height,
            }
          : current);
      });
    }
    setEditLoteoOpen(true);
    setEditLoteoError(null);
  };

  const closeEditLoteoModal = () => {
    setEditLoteoClosing(true);
    setTimeout(() => {
      setEditLoteoOpen(false);
      setEditLoteoClosing(false);
      setEditingLoteoId(null);
    }, 200);
  };

  const validateForm = (formData) => {
    if (!formData.name || formData.name.trim() === '') {
      return 'El nombre del loteo es requerido';
    }
    return null;
  };

  const submitEditLoteo = (e) => {
    e.preventDefault();
    if (editLoteoClosing || !editingLoteoId) return;
    setEditLoteoError(null);

    const validationError = validateForm(editLoteoForm);
    if (validationError) {
      setEditLoteoError(validationError);
      return;
    }

    // The server uses the old dimensions to rescale existing coordinates.
    const dimensions = {
      previous_panorama_width: editLoteoForm.previous_panorama_width || undefined,
      previous_panorama_height: editLoteoForm.previous_panorama_height || undefined,
    };
    if (submit({ id: editingLoteoId, body: loteoPatchBody(editLoteoForm), dimensions })) closeEditLoteoModal();
  };

  return {
    editLoteoOpen,
    editLoteoClosing,
    editLoteoForm,
    setEditLoteoForm,
    editLoteoLoading: !editLoteoClosing && isUpdating,
    editLoteoError,
    openEditLoteoModal,
    closeEditLoteoModal,
    submitEditLoteo,
  };
}
