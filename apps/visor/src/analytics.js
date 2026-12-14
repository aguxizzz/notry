// Analítica del visor: embudo de conversión (entrada → click en lote →
// whatsapp/formulario → envío de solicitud). Sin autenticación, best-effort:
// una falla de red nunca debe afectar la experiencia del visitante.
import { API_BASE } from './api/config.js';
import { DRY_RUN } from './urlParams.js';
import { resolveVisit } from './visitSession.js';

const EVENTS_URL = `${API_BASE}/public/visor-events`;
const LOT_CLICK_URL = `${API_BASE}/public/lots`;
const SESSION_KEY = 'notry_visor_session_id';

function generateUuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Id de la visita para el próximo evento. Vence a los 30 min sin eventos
// (visitSession.js); `renewed` avisa que arrancó una visita nueva.
function nextVisit() {
  try {
    const visit = resolveVisit(sessionStorage.getItem(SESSION_KEY), Date.now(), generateUuid);
    sessionStorage.setItem(SESSION_KEY, visit.value);
    return visit;
  } catch (_) {
    // Sin sessionStorage (modo privado viejo, iframe bloqueado): cada evento queda suelto.
    return { id: generateUuid(), renewed: false };
  }
}

// Detecta el canal de origen de la visita a partir de `?ref=`/`?utm_source=`
// o, si no hay, del referrer. Usa el mismo vocabulario que `ProspectOrigin`
// en el backend (visor_whatsapp, visor_direct, etc.) porque ya se usa para
// el campo `origin` de la precalificación — reusarlo evita tener dos
// detectores de canal divergentes en el visor.
export function detectOrigin() {
  const params = new URLSearchParams(window.location.search);
  const ref = (params.get('ref') || params.get('utm_source') || '').toLowerCase();
  if (ref) {
    if (ref.includes('whatsapp')) return 'visor_whatsapp';
    if (ref.includes('youtube'))  return 'visor_youtube';
    if (ref.includes('tiktok'))   return 'visor_tiktok';
    if (ref.includes('facebook') || ref.includes('fb')) return 'visor_facebook';
    if (ref.includes('google'))   return 'visor_google';
  }
  const referrer = document.referrer.toLowerCase();
  if (!referrer) return 'visor_direct';
  if (referrer.includes('whatsapp')) return 'visor_whatsapp';
  if (referrer.includes('youtube'))  return 'visor_youtube';
  if (referrer.includes('tiktok'))   return 'visor_tiktok';
  if (referrer.includes('facebook')) return 'visor_facebook';
  if (referrer.includes('google'))   return 'visor_google';
  return 'visor_direct';
}

// Calculado una vez: el referrer/query no cambian durante la sesión del visor (SPA).
const CHANNEL = detectOrigin();

export function trackEvent(loteoId, eventType, target = {}, extra = {}) {
  if (!loteoId || DRY_RUN) return;
  const visit = nextVisit();
  // Si la visita venció con la pestaña abierta, la nueva arranca con su propio
  // session_start (en la etapa actual) para que el embudo tenga la entrada.
  // Va por el mismo transporte que el evento, así no se pierde si es el envío del cierre.
  if (visit.renewed && eventType !== 'session_start') {
    postEvent(loteoId, visit.id, 'session_start', {}, { beacon: extra.beacon });
  }
  postEvent(loteoId, visit.id, eventType, target, extra);
}

// Segundos de atención en la etapa desde el envío anterior (activeTime.js).
// Va por sendBeacon porque se manda justo cuando la pestaña se oculta o se cierra.
export function trackActiveTime(loteoId, seconds) {
  if (seconds < 1) return;
  trackEvent(loteoId, 'active_time', {}, { activeSeconds: seconds, beacon: true });
}

function postEvent(loteoId, sessionId, eventType, target = {}, { activeSeconds = null, beacon = false } = {}) {
  const body = JSON.stringify({
    loteo_id: loteoId,
    session_id: sessionId,
    event_type: eventType,
    channel: CHANNEL,
    target_type: target.type ?? null,
    target_id: target.id ?? null,
    active_seconds: activeSeconds,
  });
  // sendBeacon sobrevive al cierre de la pestaña, pero entre dominios solo puede
  // mandar text/plain sin preflight; el back lee el JSON igual (public.py).
  if (beacon && navigator.sendBeacon?.(EVENTS_URL, new Blob([body], { type: 'text/plain' }))) return;
  fetch(EVENTS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: beacon,
  }).catch((err) => console.warn('POST visor event:', err));
}

// Click en un lote (en la foto, el plano, la órbita o la lista): suma al
// contador del lote y al embudo de la etapa.
export function trackLotClick(loteoId, lotId) {
  if (!DRY_RUN) {
    fetch(`${LOT_CLICK_URL}/${lotId}/click`, { method: 'POST' })
      .catch((err) => console.warn('POST lote click:', err));
  }
  trackEvent(loteoId, 'lote_click', { type: 'lote', id: lotId });
}
