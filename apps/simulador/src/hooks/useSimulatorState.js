// The buyer's choices for the simulator: starts from the URL, keeps it in sync with replaceState
// and hands out the selection already checked against the project (see simulatorState.js).
import { useEffect, useMemo, useReducer } from 'react';
import { parseSimulatorSearch, resolveSelection, simulatorReducer, toSimulatorSearch } from '../simulatorState.js';

const URL_WRITE_DELAY_MS = 300;

/**
 * Returns `{ state, selection, dispatch }`. `selection` is null until the project loads;
 * read amounts, plan and lot from it, not from `state`, which may hold a stale link's values.
 */
export function useSimulatorState(project) {
  const [state, dispatch] = useReducer(simulatorReducer, window.location.search, parseSimulatorSearch);
  const selection = useMemo(() => (project ? resolveSelection(project, state) : null), [project, state]);

  useEffect(() => {
    if (!selection) return undefined;
    // Wait until the slider rests: Safari throws after 100 replaceState calls in 30 seconds,
    // and a drag fires dozens. A new selection before the timer cancels the pending write.
    const timer = setTimeout(() => {
      const { pathname, search, hash } = window.location;
      const next = toSimulatorSearch(search, selection);
      // replaceState, not pushState: moving the slider shouldn't fill the back button's history.
      if (next !== search) window.history.replaceState(window.history.state, '', `${pathname}${next}${hash}`);
    }, URL_WRITE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [selection]);

  return { state, selection, dispatch };
}
