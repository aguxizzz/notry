// Loads and decodes an image ahead of drawing it, to know its natural size (the plan's proportions) or that it
// failed (then the simulator hides the plan). LotMap draws the same decoded image on its canvas.
import { useEffect, useState } from 'react';

/** Includes the decoded photo when ready, or returns 'error' right away without a URL. */
export function useImageSize(url) {
  const [result, setResult] = useState({ url: null, status: 'loading', width: 0, height: 0 });

  useEffect(() => {
    if (!url) return undefined;
    let current = true;
    const image = new Image();
    image.src = url;
    // decode(), not onload: 'ready' waits until the pixels are decoded too, so the plan's first
    // paint brings the drawing together with the tags instead of the tags alone for a few frames.
    image.decode().then(
      () => current && setResult({ url, status: 'ready', photo: image, width: image.naturalWidth, height: image.naturalHeight }),
      () => current && setResult({ url, status: 'error', width: 0, height: 0 }),
    );
    return () => { current = false; };
  }, [url]);

  if (!url) return { status: 'error', width: 0, height: 0 };
  // A result for a previous url doesn't count: the new image is still loading.
  return result.url === url ? result : { status: 'loading', width: 0, height: 0 };
}
