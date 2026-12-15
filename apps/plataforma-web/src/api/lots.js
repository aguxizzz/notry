import { API_BASE } from '../config';
import { logActivity } from './activityLogs';

// manzana/frente/fondo/orientación son opcionales. En el PATCH se mandan como
// null cuando quedan vacíos (para poder borrarlos); en el POST se omiten.
function lotDetailsBody(form, sendNulls) {
  const body = {};
  const manzana = form.manzana?.trim();
  if (manzana) body.manzana = manzana;
  else if (sendNulls) body.manzana = null;
  for (const key of ['frente', 'fondo']) {
    if (form[key] !== '' && form[key] != null) body[key] = parseFloat(form[key]);
    else if (sendNulls) body[key] = null;
  }
  if (form.orientation) body.orientation = form.orientation;
  else if (sendNulls) body.orientation = null;
  return body;
}

export async function createLot({ apiFetch, createLotForm, loteOwnerId, addActivity }) {
  const body = {};
  if (createLotForm.name) body.name = createLotForm.name;
  if (createLotForm.price !== '') body.price = parseFloat(createLotForm.price);
  if (createLotForm.area_m2 !== '') body.area_m2 = parseFloat(createLotForm.area_m2);
  if (createLotForm.loteo_id) body.loteo_id = createLotForm.loteo_id;
  if (createLotForm.status) body.status = createLotForm.status;
  if (createLotForm.comments?.trim()) body.comments = createLotForm.comments.trim();
  if (createLotForm.image_urls?.length) body.image_urls = createLotForm.image_urls;
  Object.assign(body, lotDetailsBody(createLotForm, false));
  const res = await apiFetch(`${API_BASE}/lots`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res?.id) {
    logActivity({ apiFetch, activityType: 'lote_created', entityType: 'lote', entityId: res.id, loteOwnerId, description: `Lote "${res.name || 'Sin nombre'}" creado`, name: res.name || 'Sin nombre', addActivity });
  }
  return res;
}

// The optimistic edit uses the same values the server receives, including cleared fields.
export function lotPatchBody(form) {
  return {
    status: form.status,
    ...(form.name && { name: form.name }),
    ...(form.loteo_id && { loteo_id: form.loteo_id }),
    price: form.price === '' ? null : parseFloat(form.price),
    area_m2: form.area_m2 === '' ? null : parseFloat(form.area_m2),
    comments: form.comments?.trim() || null,
    // An untouched gallery must leave the server list alone. An empty array clears it.
    ...(form.image_urls !== undefined && { image_urls: form.image_urls }),
    ...lotDetailsBody(form, true),
  };
}

export async function patchLot({ apiFetch, editingLotId, body, loteOwnerId, addActivity }) {
  const res = await apiFetch(`${API_BASE}/lots/${editingLotId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res?.id) {
    logActivity({ apiFetch, activityType: 'lote_updated', entityType: 'lote', entityId: res.id, loteOwnerId, description: `Lote "${res.name || 'Sin nombre'}" actualizado`, name: res.name || 'Sin nombre', addActivity });
  }
  return res;
}

export async function deleteLot({ apiFetch, lotId, lotName, loteOwnerId, addActivity }) {
  logActivity({ apiFetch, activityType: 'lote_deleted', entityType: 'lote', entityId: lotId, loteOwnerId, description: `Lote "${lotName || 'Sin nombre'}" eliminado`, name: lotName || 'Sin nombre', addActivity });
  await apiFetch(`${API_BASE}/lots/${lotId}`, { method: 'DELETE' });
}

