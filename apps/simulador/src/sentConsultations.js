// Which lots this browser already sent a consultation for, per project, as kept in localStorage.
// Pure: useSentConsultations wires it to React and the storage. Shape: { [lotId]: { name, phone, sentAt } }.

export const sentStorageKey = (projectId) => `notry-simulator:consultations:${projectId}`;

/** Parses what's stored. Anything missing or malformed (edited by hand, old format) reads as "none sent". */
export function parseSent(raw) {
  try {
    const data = JSON.parse(raw);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

/** The map with `lotId` marked as sent by `contact` at `now`. A new object: the old one stays as is. */
export function addSent(sent, lotId, { name, phone }, now = new Date()) {
  return { ...sent, [lotId]: { name, phone, sentAt: now.toISOString() } };
}
