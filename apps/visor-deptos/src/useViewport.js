// Window size as React state, so anything framed in screen pixels (the facade
// camera, the floor plan's framing) re-frames on resize.
import { useLayoutEffect, useState } from 'react';

export function useViewport() {
  const [size, setSize] = useState(() => ({
    w: window.innerWidth,
    h: window.innerHeight,
  }));
  useLayoutEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return size;
}
