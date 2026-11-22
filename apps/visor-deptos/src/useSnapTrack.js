// Shared logic for the horizontal photo strips (the one on the ficha and the fullscreen one in
// PhotoLightbox): a scroll-snap track where every photo is as wide as the track itself.
import { useCallback, useRef, useState } from 'react';

// Returns the track ref, the photo currently in view and go(i) to move to another one.
// The index follows the scroll, so swiping with a finger and the arrows stay in sync.
export function useSnapTrack(start = 0) {
  const ref = useRef(null);
  const [index, setIndex] = useState(start);

  // Every photo takes the whole width, so the position is just scroll / width.
  const onScroll = useCallback(() => {
    const el = ref.current;
    if (el.clientWidth) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  }, []);

  const go = useCallback((to, smooth = true) => {
    const el = ref.current;
    if (!el) return;
    el.scrollTo({ left: to * el.clientWidth, behavior: smooth ? 'smooth' : 'instant' });
    // An instant jump may not fire a scroll event if nothing moved; set it by hand too.
    if (!smooth) setIndex(to);
  }, []);

  return { ref, index, onScroll, go };
}
