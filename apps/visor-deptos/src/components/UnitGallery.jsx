// Unit photos at the top of the ficha (UnitPanel). A scroll-snap strip: swiped on the phone,
// arrows on desktop. Tapping a photo or the fullscreen button opens PhotoLightbox.
import { useState } from 'react';
import { useSnapTrack } from '../useSnapTrack.js';
import PhotoLightbox from './PhotoLightbox.jsx';

export default function UnitGallery({ images }) {
  const { ref, index, onScroll, go } = useSnapTrack();
  const [fullscreen, setFullscreen] = useState(false);

  const many = images.length > 1;

  // Coming back from fullscreen, the strip shows the photo the person ended on.
  const closeFullscreen = (at) => {
    setFullscreen(false);
    if (at !== index) go(at, false);
  };

  return (
    <div className="unit-gallery">
      {/* A click only fires on a tap, not at the end of a swipe, so swiping doesn't open it. */}
      <div className="unit-gallery__track" ref={ref} onScroll={many ? onScroll : undefined} onClick={() => setFullscreen(true)}>
        {images.map((src, i) => (
          // Only the first one loads up front; the rest as they come close while swiping.
          <img key={src} src={src} alt={`Foto ${i + 1} de ${images.length}`} loading={i === 0 ? 'eager' : 'lazy'} draggable="false" />
        ))}
      </div>

      {many && (
        <>
          <button type="button" className="unit-gallery__nav is-prev" aria-label="Foto anterior" disabled={index === 0} onClick={() => go(index - 1)}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <button type="button" className="unit-gallery__nav is-next" aria-label="Foto siguiente" disabled={index === images.length - 1} onClick={() => go(index + 1)}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
          <span className="unit-gallery__count">{index + 1} / {images.length}</span>
        </>
      )}

      {/* Top-right, the same spot as the lightbox's exit, so entering and leaving happen under the same finger. */}
      <button type="button" className="round-btn unit-gallery__expand" aria-label="Ver fotos en pantalla completa" onClick={() => setFullscreen(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
      </button>

      {fullscreen && <PhotoLightbox images={images} start={index} onClose={closeFullscreen} />}
    </div>
  );
}
