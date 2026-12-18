// Which lots this browser already sent a consultation for, per project, as kept in localStorage.
// Pure: useSentConsultations wires it to React and the storage.
// Shape: { [lotId]: { name, phone, sentAt, id?, token?, locked? } }.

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

/**
 * The map with `lotId` marked as sent by `contact` at `now`. A new object: the old one stays as is.
 * `id` and `token` (from the back) let the buyer correct or withdraw it later; entries stored
 * before they existed have neither, and stay read-only.
 */
export function addSent(sent, lotId, { name, phone, id, token }, now = new Date()) {
  const entry = { name, phone, sentAt: now.toISOString() };
  if (id && token) Object.assign(entry, { id, token });
  return { ...sent, [lotId]: entry };
}

/** The map with `lotId`'s entry replaced by `entry`, or dropped when it's null (undone). */
export function withEntry(sent, lotId, entry) {
  const { [lotId]: _dropped, ...rest } = sent;
  return entry ? { ...rest, [lotId]: entry } : rest;
}

/** True when the buyer can still correct or withdraw it: it has a token and no advisor took it. */
export const isEditable = (entry) => Boolean(entry?.token && !entry.locked);
