// The lot plan: the loteo's drawing with the lots that fit the budget outlined on top and a tag
// with each one's installment. Fits, turns and zooms the drawing on a stage with planLayout.js,
// and glides between stages; App decides which lots and which stage.
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useElementSize } from '../hooks/useElementSize.js';
import { t } from '../i18n.js';
import { fitPlane, labelsFitAmounts, photoCrop, planeMatrix, tweenCrop, tweenPlane, unionBounds } from '../planLayout.js';
import { formatInstallment } from '../simulator.js';
import './LotMap.css';

// Stage change: long enough to follow the zoom out and back in, short enough not to wait on it.
const GLIDE_MS = 900;
// A cosine keeps the middle of the pan from racing past at triple speed.
const easeInOut = (t) => (1 - Math.cos(Math.PI * t)) / 2;

/** Lay out the interactive overlay only at rest, so tags don't jump in size on departure. */
function paintPlane(element, plane) {
  const { style } = element;
  style.width = `${plane.width}px`;
  style.height = `${plane.height}px`;
  style.left = `${plane.left}px`;
  style.top = `${plane.top}px`;
  style.transform = `matrix(${planeMatrix(plane, plane).join(',')})`;
  // Tags turn back by the same angle so their text stays upright; CSS reads it.
  style.setProperty('--counter-angle', `${-plane.angle}deg`);
}

/**
 * Draws the photo on `canvas` (sized to the box, `dpr` device px per CSS px) as `plane` shows it,
 * cropped to `crop` (photoCrop insets). Keep this surface even at rest so a newly visible
 * image never has to paint in tiles over the last frame.
 */
function drawPhoto(canvas, photo, plane, crop, dpr) {
  const context = canvas.getContext('2d');
  // Work in image pixels so outlines and photo share exactly the same scale.
  const width = plane.width / plane.scale;
  const height = plane.height / plane.scale;
  const ox = plane.originX * plane.width;
  const oy = plane.originY * plane.height;
  const [top, right, bottom, left] = crop;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.save();
  // Same steps as the CSS: sit at left/top, turn around the origin, then scale the image.
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.translate(plane.left + ox, plane.top + oy);
  context.rotate((plane.angle * Math.PI) / 180);
  context.translate(-ox, -oy);
  context.scale(plane.scale, plane.scale);
  context.beginPath();
  context.roundRect(left * width, top * height, (1 - left - right) * width, (1 - top - bottom) * height, 12 / plane.scale);
  context.clip();
  context.drawImage(photo, 0, 0, width, height);
  context.restore();
}

/** Keep mouse movement local to the overlay so it never recalculates the camera or tag sizes. */
function LotOverlay({ lots, stage, selectedId, onSelect }) {
  const [hoveredId, setHoveredId] = useState(null);
  // Only the two highlight copies change on hover. Reuse the interactive elements underneath.
  const { polygons, tags, points } = useMemo(() => {
    const polygons = [];
    const tags = [];
    const points = new Map();
    for (const lot of lots) {
      const offstage = Boolean(stage && lot.sector !== stage);
      // Both the clickable polygon and its highlight use the same prepared SVG coordinates.
      points.set(lot.id, lot.svgPoints);
      // Both targets light the same outline. A tap can fire enter without a matching leave.
      const handlers = {
        onClick: () => onSelect(lot.id),
        onPointerEnter: (event) => event.pointerType === 'mouse' && setHoveredId(lot.id),
        onPointerLeave: () => setHoveredId(null),
      };
      polygons.push(
        <polygon key={lot.id} className={offstage ? 'is-offstage' : undefined} points={lot.svgPoints} {...handlers} />,
      );
      // Screen readers and the visible tag share the same formatted amount.
      const installment = formatInstallment(lot);
      tags.push(
        <button
          key={lot.id}
          type="button"
          className={`lot-map__tag${offstage ? ' is-offstage' : ''}`}
          aria-pressed={lot.id === selectedId}
          aria-label={`${lot.name}, ${installment}`}
          aria-hidden={offstage || undefined}
          tabIndex={offstage ? -1 : undefined}
          style={{ left: `${lot.label[0] * 100}%`, top: `${lot.label[1] * 100}%` }}
          {...handlers}
        >
          <b>{installment}</b>
          <span>{lot.chip}</span>
        </button>,
      );
    }
    return { polygons, tags, points };
  }, [lots, stage, selectedId, onSelect]);

  // SVG paints in order. Keep the selection on top without moving the pointer target.
  const hovered = hoveredId !== selectedId && points.get(hoveredId);
  const selected = points.get(selectedId);
  return (
    <>
      <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
        {polygons}
        {hovered && <polygon className="is-highlight" points={hovered} />}
        {selected && <polygon className="is-highlight" points={selected} />}
      </svg>
      {tags}
    </>
  );
}

/**
 * `lots` come from planLots() (outline + label point) merged with the simulation (installment),
 * from every stage: the ones outside `stage` stay drawn, faded, so the plan never goes blank.
 * `image` is useImageSize()'s result: until it's ready only the dotted background shows.
 * `landscape` forces the orientation on phones (see fitPlane); undefined on desktop.
 * `focus`: bounds of the stage to zoom on (planStages); undefined shows the whole drawing.
 * `fill`: keep the photo covering the box (phones, see placePlane).
 * `inactive`: hidden under the list (styles.css hides it); inert keeps its tags out of reach.
 */
function LotMap({ image, lots, stage, selectedId, onSelect, landscape, focus, fill = false, inactive = false }) {
  const [ref, box] = useElementSize();
  const planeRef = useRef(null);
  const canvasRef = useRef(null);
  // Keep the actual frame and the overlay's original layout if a second click interrupts a glide.
  const shownRef = useRef(null);
  const fitted = image.status === 'ready' ? fitPlane(box, image, { landscape, focus, fill }) : null;
  // A collapsed map has no usable scale for the zoom or the overlay matrix.
  const plane = fitted?.scale > 0 ? fitted : null;
  // Too many small lots for amounts: tags fall back to the lot number. Judged on the stage the
  // plan is headed to, at its zoom; the faded ones follow along.
  const compact = plane ? !labelsFitAmounts(lots.filter((lot) => !stage || lot.sector === stage), plane) : false;

  // The drawing's geometry is written straight on the element, not through React: a glide
  // moves it every frame, and re-rendering ~70 tags each time stuttered on phones. Keyed on
  // the numbers, so a hover or a slider move (same frame) doesn't restart anything.
  const planeKey = plane && JSON.stringify(plane);
  useLayoutEffect(() => {
    const element = planeRef.current;
    if (!element || !plane) {
      shownRef.current = null;
      return undefined;
    }
    const canvas = canvasRef.current;
    const shown = shownRef.current;
    const dpr = window.devicePixelRatio || 1;
    // Assigning either dimension clears the canvas, even if the value didn't change.
    const width = Math.round(box.width * dpr);
    const height = Math.round(box.height * dpr);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const crop = fill ? [0, 0, 0, 0] : photoCrop(plane);
    let frame = 0;
    const settle = () => {
      drawPhoto(canvas, image.photo, plane, crop, dpr);
      paintPlane(element, plane);
      shownRef.current = { plane, base: plane, stage, focus, crop };
      delete element.dataset.gliding;
      element.inert = false;
    };
    // Only a change of stage glides. A resize or the first paint just lands.
    if (!shown || shown.stage === stage || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      settle();
      return undefined;
    }
    // An interrupted glide is already in motion. Go straight to the new target without
    // pulling back to the overview a second time.
    const wideScale = shown.base === shown.plane
      ? fitPlane(box, image, { landscape, focus: unionBounds(shown.focus, focus), fill }).scale
      : Infinity;
    // Keep the switch usable, but don't let moving lots trigger hover or selection.
    element.dataset.gliding = '';
    element.inert = true;
    let start;
    const step = (now) => {
      start ??= now;
      const t = Math.min(1, (now - start) / GLIDE_MS);
      if (t >= 1) {
        settle();
        return;
      }
      const current = tweenPlane(shown.plane, plane, easeInOut(t), wideScale);
      const insets = tweenCrop(shown.crop, crop, t);
      drawPhoto(canvas, image.photo, current, insets, dpr);
      element.style.transform = `matrix(${planeMatrix(shown.base, current).join(',')})`;
      shownRef.current = { plane: current, base: shown.base, stage, focus, crop: insets };
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
    // planeKey captures the fitted geometry without depending on a new object every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planeKey, stage, fill, image.photo, box.width, box.height, landscape]);

  return (
    <div ref={ref} className="lot-map" inert={inactive}>
      {plane && <canvas ref={canvasRef} className="lot-map__photo" role="img" aria-label={t.app.map} />}
      {plane && (
        <div ref={planeRef} className={`lot-map__plane${compact ? ' is-compact' : ''}`}>
          <LotOverlay lots={lots} stage={stage} selectedId={selectedId} onSelect={onSelect} />
        </div>
      )}
    </div>
  );
}

// Under the list the map is inert, so lot data and click handlers can wait until it reappears.
// Keep the camera current so returning to the plan never starts a delayed stage transition.
export default memo(LotMap, (previous, next) =>
  previous.inactive && next.inactive &&
  previous.image === next.image && previous.stage === next.stage && previous.focus === next.focus &&
  previous.landscape === next.landscape && previous.fill === next.fill
);
