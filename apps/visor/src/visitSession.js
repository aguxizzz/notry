// Visit id with an inactivity timeout, for the visor analytics (analytics.js).
// Pure and storage-agnostic so it can be tested in Node; analytics.js does the
// sessionStorage reads and writes.

// Same idle cutoff as Google Analytics: after 30 min without events, a returning
// tab (restored, reloaded the next day, left open overnight) counts as a new visit.
export const VISIT_TIMEOUT_MS = 30 * 60 * 1000;

/**
 * Decides which visit id the next event belongs to.
 * `stored` is the raw sessionStorage value: JSON `{ id, lastActivity }`, or a bare
 * uuid written by the old version (no timestamp, so it's treated as expired).
 * Returns `{ id, renewed, value }`: `renewed` means a new visit started here, and
 * `value` is what to write back, with `lastActivity` moved to `now`.
 */
export function resolveVisit(stored, now, makeId, timeoutMs = VISIT_TIMEOUT_MS) {
  const previous = parseStored(stored);
  const alive = previous && now - previous.lastActivity <= timeoutMs;
  const id = alive ? previous.id : makeId();
  return {
    id,
    renewed: !alive,
    value: JSON.stringify({ id, lastActivity: now }),
  };
}

function parseStored(stored) {
  if (!stored) return null;
  try {
    const parsed = JSON.parse(stored);
    if (typeof parsed?.id === 'string' && Number.isFinite(parsed.lastActivity)) return parsed;
  } catch (_) { /* old bare-uuid format or garbage: start over */ }
  return null;
}
