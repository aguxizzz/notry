// Tells React whether a CSS media query matches, and re-renders when it flips.
// The simulator uses it to put the budget form in a side panel or in a bottom sheet.
import { useCallback, useSyncExternalStore } from 'react';

export const PHONE_QUERY = '(max-width: 850px)';

export function useMediaQuery(query) {
  const subscribe = useCallback((onChange) => {
    const media = window.matchMedia(query);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}
