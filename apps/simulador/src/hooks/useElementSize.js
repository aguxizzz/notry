// Size of a DOM element, kept current with ResizeObserver (window resize, sheet, rotation...).
// The plan uses it to refit the drawing to the space it actually gets.
import { useEffect, useState } from 'react';

/** Returns [ref callback, { width, height }]. Size is 0×0 until the element mounts. */
export function useElementSize() {
  const [element, setElement] = useState(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((current) => (current.width === width && current.height === height ? current : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  // A callback ref (setElement) instead of useRef, so the effect reruns if the element remounts.
  return [setElement, size];
}
