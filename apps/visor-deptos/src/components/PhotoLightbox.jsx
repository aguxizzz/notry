// Fullscreen gallery for a unit's photos, opened from UnitGallery. Dark backdrop, the photo
// whole (contain, never cropped), thumbnails along the bottom and the exit top-right.
// Closes with the X, Escape or a click on the dark backdrop, fading out before unmounting.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSnapTrack } from '../useSnapTrack.js';

export default function PhotoLightbox({ images, start, onClose }) {
  const { ref, index, onScroll, go } = useSnapTrack(start);
  const closeBtn = useRef(null);
  const thumbs = useRef(null);
  const many = images.length > 1;
  // Closing only starts the fade-out; onClose (which unmounts this) runs when it ends.
  const [closing, setClosing] = useState(false);

  // Opens right on the photo that was showing in the ficha, without scrolling past the others.
  useLayoutEffect(() => {
    go(start, false);
    closeBtn.current?.focus({ preventScroll: true });
  }, [go, start]);

  // Keeps the active thumbnail in view when there are more than fit in the row.
  useEffect(() => {
    const thumb = thumbs.current?.children[index];
    thumb?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [index]);

  // Capture phase on window runs before App's Escape handler (bubble phase), and stopping it
  // there keeps Escape from also closing the ficha underneath.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setClosing(true);
      else if (e.key === 'ArrowLeft' && index > 0) go(index - 1);
      else if (e.key === 'ArrowRight' && index < images.length - 1) go(index + 1);
      else return;
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [index, images.length, go]);

  // Anything that isn't a photo or a button is backdrop. A swipe doesn't fire a click,
  // so passing photos on the phone never closes it by accident.
  const onBackdrop = (e) => {
    if (!e.target.closest('img, button')) setClosing(true);
  };

  // Only the root's own fade-out counts; animations of children bubble up here too.
  const onAnimationEnd = (e) => {
    if (closing && e.target === e.currentTarget) onClose(index);
  };

  // Portal to <body>: the ficha slides in with a transform, and a fixed element inside a
  // transformed parent is positioned against that parent instead of the screen.
  return createPortal(
    <div
      className={`lightbox${closing ? ' is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Fotos de la unidad"
      onClick={onBackdrop}
      onAnimationEnd={onAnimationEnd}
    >
      <div className="lightbox__track" ref={ref} onScroll={many ? onScroll : undefined}>
        {images.map((src, i) => (
          <div key={src} className="lightbox__slide">
            {/* Neighbours of the open photo load first; the rest wait until they come close. */}
            <img src={src} alt={`Foto ${i + 1} de ${images.length}`} loading={Math.abs(i - start) <= 1 ? 'eager' : 'lazy'} draggable="false" />
          </div>
        ))}
      </div>

      {many && (
        <>
          <button type="button" className="lightbox__nav is-prev" aria-label="Foto anterior" disabled={index === 0} onClick={() => go(index - 1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <button type="button" className="lightbox__nav is-next" aria-label="Foto siguiente" disabled={index === images.length - 1} onClick={() => go(index + 1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>

          <div className="lightbox__foot">
            <span className="lightbox__count">{index + 1} / {images.length}</span>
            <div className="lightbox__thumbs" ref={thumbs}>
              {images.map((src, i) => (
                <button
                  key={src}
                  type="button"
                  className={i === index ? 'is-active' : undefined}
                  aria-label={`Ver foto ${i + 1}`}
                  aria-current={i === index || undefined}
                  onClick={() => go(i)}
                >
                  <img src={src} alt="" loading="lazy" draggable="false" />
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      <button type="button" className="round-btn lightbox__close" ref={closeBtn} aria-label="Cerrar fotos" onClick={() => setClosing(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>,
    document.body,
  );
}
