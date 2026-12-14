// Counts the seconds a visitor actually pays attention to the visor, for the
// `active_time` events (analytics.js). Pure: every call gets `now`, so the test can
// drive it without timers or a DOM; useActiveTime.js wires it to the browser.

// Without a pointer, wheel or key event for this long, the visitor is assumed to be
// reading something else or away from the screen, and the count stops.
export const IDLE_MS = 60 * 1000;

// How often useActiveTime sends what it has, in case the send on hide never arrives.
export const FLUSH_INTERVAL_MS = 90 * 1000;

// The back rejects a single send above this (MAX_ACTIVE_SECONDS in notry-back).
export const MAX_SECONDS_PER_SEND = 150;

/**
 * Active = tab visible and some interaction in the last IDLE_MS.
 * Starts as if the visitor had just interacted: opening the visor is attention.
 */
export function createActiveTimer(now, { idleMs = IDLE_MS } = {}) {
  let visible = true;
  let lastInteraction = now;
  let lastTick = now;
  let pendingMs = 0;

  // Adds the active part of [lastTick, t]: it stops idleMs after the last interaction,
  // so a long gap between calls (sleep, throttled timer) only counts that minute.
  function advance(t) {
    if (visible) {
      const end = Math.min(t, lastInteraction + idleMs);
      if (end > lastTick) pendingMs += end - lastTick;
    }
    lastTick = Math.max(lastTick, t);
  }

  return {
    interact(t) {
      advance(t);
      lastInteraction = t;
    },

    // Coming back to the tab counts as an interaction: the visitor chose to look again.
    setVisible(isVisible, t) {
      advance(t);
      if (isVisible && !visible) lastInteraction = t;
      visible = isVisible;
    },

    /**
     * Whole seconds accumulated since the last take, capped at MAX_SECONDS_PER_SEND.
     * The sub-second remainder carries over to the next take; 0 means nothing to send.
     */
    take(t) {
      advance(t);
      const seconds = Math.floor(pendingMs / 1000);
      pendingMs -= seconds * 1000;
      return Math.min(seconds, MAX_SECONDS_PER_SEND);
    },
  };
}
