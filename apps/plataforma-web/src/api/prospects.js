import { API_BASE } from '../config';
import { logActivity } from './activityLogs';

// Use the same contact fields in the new row and the request.
export function prospectCreateBody(form) {
  return {
    ...prospectPatchBody({ ...form, origin: 'web_platform' }),
    lote_id: form.lote_id,
  };
}

export async function createProspect({ apiFetch, id, body, loteOwnerId, addActivity }) {
  const res = await apiFetch(`${API_BASE}/prospects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, id }),
  });
  logActivity({ apiFetch, activityType: 'prospect_created', entityType: 'prospect', entityId: res.id, loteOwnerId, description: `Prospecto "${res.name}" creado`, extraData: { prospect_name: res.name }, name: res.name, addActivity });
  return res;
}

// Clearing contact fields sends null so the server removes the old values.
export function prospectPatchBody(form) {
  return {
    name: form.name,
    category: form.category,
    email: form.email || null,
    phone: form.phone || null,
    origin: form.origin || null,
  };
}

// The board and the edit form use the same API and activity record.
export async function patchProspect({ apiFetch, id, body, loteOwnerId, addActivity }) {
  const res = await apiFetch(`${API_BASE}/prospects/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const name = res?.name || body.name || 'Sin nombre';
  logActivity({ apiFetch, activityType: 'prospect_updated', entityType: 'prospect', entityId: id, loteOwnerId, description: `Prospecto "${name}" actualizado`, extraData: { prospect_name: name }, name, addActivity });
  return res;
}

// The server records its own timestamp and replaces the optimistic one on sync.
export async function updateLastContact({ apiFetch, id, prospectName, observationNotes, loteOwnerId, addActivity }) {
  const res = await apiFetch(`${API_BASE}/prospects/${id}/last-contact`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(observationNotes ? { observation_notes: observationNotes } : {}),
  });
  logActivity({ apiFetch, activityType: 'prospect_contacted', entityType: 'prospect', entityId: id, loteOwnerId, description: observationNotes || 'Contacto registrado', extraData: { prospect_name: prospectName }, name: prospectName, addActivity });
  return res;
}

// Activity logging still requires the entity to exist at the time of the request.
export async function deleteProspect({ apiFetch, id, name, loteOwnerId, addActivity }) {
  logActivity({ apiFetch, activityType: 'prospect_deleted', entityType: 'prospect', entityId: id, loteOwnerId, description: `Prospecto "${name}" eliminado`, extraData: { prospect_name: name }, name, addActivity });
  await apiFetch(`${API_BASE}/prospects/${id}`, { method: 'DELETE' });
}
