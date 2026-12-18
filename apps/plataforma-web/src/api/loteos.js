import { API_BASE } from '../config';
import { logActivity } from './activityLogs';

// Blank create form, shared by the create modal and the reset after a successful create.
// `launched` starts on, like the server default: a new stage is on sale unless turned off.
export function emptyLoteoForm() {
  return { name: '', slug: '', image_url: '', thumbnail_url: '', blueprint_url: '', blueprint_thumbnail_url: '', panorama_width: null, panorama_height: null, latitude: '', longitude: '', loading_gallery: [], launched: true };
}

export async function createLoteo({ apiFetch, createLoteoForm, setCreateLoteoLoading, setCreateLoteoError, setCreateLoteoOpen, setCreateLoteoForm, onSuccess, onAddLoteo, loteOwnerId, addActivity }) {
  setCreateLoteoLoading(true);
  setCreateLoteoError(null);

  try {
    const res = await apiFetch(`${API_BASE}/loteos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: createLoteoForm.name,
        slug: createLoteoForm.slug,
        image_url: createLoteoForm.image_url,
        thumbnail_url: createLoteoForm.thumbnail_url || undefined,
        panorama_width: createLoteoForm.panorama_width || undefined,
        panorama_height: createLoteoForm.panorama_height || undefined,
        blueprint_url: createLoteoForm.blueprint_url,
        blueprint_thumbnail_url: createLoteoForm.blueprint_thumbnail_url || undefined,
        latitude: createLoteoForm.latitude !== '' ? parseFloat(createLoteoForm.latitude) : undefined,
        longitude: createLoteoForm.longitude !== '' ? parseFloat(createLoteoForm.longitude) : undefined,
        loading_gallery: createLoteoForm.loading_gallery?.length ? createLoteoForm.loading_gallery : undefined,
        launched: createLoteoForm.launched,
        text_annotations: [],
      }),
    });
    onAddLoteo?.(res);
    setCreateLoteoOpen(false);
    setCreateLoteoForm(emptyLoteoForm());
    if (res?.id) {
      logActivity({ apiFetch, activityType: 'loteo_created', entityType: 'loteo', entityId: res.id, loteOwnerId, description: `Loteo "${res.name}" creado`, name: res.name, addActivity });
    }
    onSuccess?.();
  } catch (error) {
    setCreateLoteoError(error.message);
  } finally {
    setCreateLoteoLoading(false);
  }
}

export async function deleteLoteo({ apiFetch, loteoId, loteoName, loteOwnerId, addActivity }) {
  logActivity({ apiFetch, activityType: 'loteo_deleted', entityType: 'loteo', entityId: loteoId, loteOwnerId, description: `Loteo "${loteoName}" eliminado`, name: loteoName, addActivity });
  await apiFetch(`${API_BASE}/loteos/${loteoId}`, { method: 'DELETE' });
}

// Use the wire fields in the optimistic row, excluding omitted values.
export function loteoPatchBody(form) {
  return {
    name: form.name,
    slug: form.slug,
    image_url: form.image_url,
    ...(form.thumbnail_url && { thumbnail_url: form.thumbnail_url }),
    ...(form.panorama_width && { panorama_width: form.panorama_width }),
    ...(form.panorama_height && { panorama_height: form.panorama_height }),
    blueprint_url: form.blueprint_url,
    ...(form.blueprint_thumbnail_url && { blueprint_thumbnail_url: form.blueprint_thumbnail_url }),
    ...(form.latitude !== '' && { latitude: parseFloat(form.latitude) }),
    ...(form.longitude !== '' && { longitude: parseFloat(form.longitude) }),
    loading_gallery: form.loading_gallery ?? [],
    // false: the visor shows this stage as "Próximamente" and doesn't let visitors in.
    launched: form.launched,
  };
}

// Both editors patch the same entity and record activity after it saves.
export async function patchLoteo({ apiFetch, id, body, loteOwnerId, addActivity }) {
  const res = await apiFetch(`${API_BASE}/loteos/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res?.id) {
    const description = 'services' in body
      ? `Servicios de "${res.name}" actualizados`
      : `Loteo "${res.name}" actualizado`;
    logActivity({ apiFetch, activityType: 'loteo_updated', entityType: 'loteo', entityId: res.id, loteOwnerId, description, name: res.name, addActivity });
  }
  return res;
}
