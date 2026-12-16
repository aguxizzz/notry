// Remembers in localStorage which lots this browser already consulted, so the simulator shows
// "consulta enviada" instead of letting the buyer send the same lot twice (see sentConsultations.js).
import { useEffect, useState } from 'react';
import { addSent, parseSent, sentStorageKey } from '../sentConsultations.js';

// Storage can throw: blocked cookies, Safari private mode, a third-party iframe. Then it's memory only.
function readSent(projectId) {
  try {
    return parseSent(window.localStorage.getItem(sentStorageKey(projectId)));
  } catch {
    return {};
  }
}

/**
 * Returns `{ sent, markSent }`: `sent[lotId]` is `{ name, phone, sentAt }` for a consulted lot,
 * and `markSent(lotId, contact)` records one. `projectId` is null until the config loads.
 */
export function useSentConsultations(projectId) {
  const [store, setStore] = useState({ projectId: null, sent: {} });
  // Read again when the project arrives (or changes). Adjusting state while rendering, like the
  // budget sheet in App, avoids a first frame where a consulted lot looks unconsulted.
  if (store.projectId !== projectId) setStore({ projectId, sent: projectId ? readSent(projectId) : {} });

  useEffect(() => {
    if (!store.projectId) return;
    try {
      window.localStorage.setItem(sentStorageKey(store.projectId), JSON.stringify(store.sent));
    } catch {
      // Not saved for the next visit, but still blocked for the rest of this one.
    }
  }, [store]);

  // Functional update: two consultations finishing close together both end up recorded.
  const markSent = (lotId, contact) => setStore((prev) => ({ ...prev, sent: addSent(prev.sent, lotId, contact) }));

  return { sent: store.sent, markSent };
}
