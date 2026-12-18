// Merges the activity logs from /sync with the entries the platform added locally
// (logActivity) before the server returned them. Used by hooks/useActivityFeed.js.

// The optimistic entry and its server row share type and description (see logActivity).
export const activitySignature = (activity) => `${activity.type}|${activity.description}`;

/**
 * The server list plus the local entries it doesn't have yet, newest first.
 * Rows the server stopped sending (deleted, or past the 50 most recent) drop out.
 * Returns `previous` itself when nothing changed, so React skips the re-render.
 */
export function mergeActivityFeed(previous, incoming) {
  const incomingSignatures = new Set(incoming.map(activitySignature));
  const pending = previous.filter(activity => activity.isOptimistic && !incomingSignatures.has(activitySignature(activity)));
  const next = pending.length ? [...pending, ...incoming].sort((a, b) => b.ts - a.ts) : incoming;
  const unchanged = next.length === previous.length && next.every((activity, i) => activity.id === previous[i].id);
  return unchanged ? previous : next;
}
