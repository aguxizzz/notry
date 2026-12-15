// Whether a CSS media query matches right now, updated when the viewport changes.
// For layout decisions CSS alone can't make (e.g. regrouping chart data on phones).
import { useEffect, useState } from 'react';

export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);

  useEffect(() => {
    const mql = window.matchMedia(query);
    const update = () => setMatches(mql.matches);
    update(); // the query may have changed since the first render
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, [query]);

  return matches;
}
