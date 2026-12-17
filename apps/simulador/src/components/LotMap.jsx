// The lot plan: the loteo's drawing with the lots that fit the budget outlined on top and a tag
// with each one's installment. Fits, turns and zooms the drawing on a stage with planLayout.js;
// App decides which lots and which stage.
import { useState } from 'react';
import { useElementSize } from '../hooks/useElementSize.js';
import { fitPlane, labelsFitAmounts } from '../planLayout.js';
import { formatInstallment } from '../simulator.js';
import './LotMap.css';

/**
 * `lots` come from planLots() (outline + label point) merged with the simulation (installment).
 * `image` is useImageSize()'s result: until it's ready only the dotted background shows.
 * `landscape` forces the orientation on phones (see fitPlane); undefined on desktop.
 * `focus`: bounds of the stage to zoom on (planStages); undefined shows the whole drawing.
 * `inactive`: hidden under the list (styles.css hides it); inert keeps its tags out of reach.
 */
export default function LotMap({ imageUrl, image, lots, selectedId, onSelect, landscape, focus, inactive = false }) {
  const [ref, box] = useElementSize();
  // Lot under the mouse, on its outline or on its tag. State and not CSS :hover because the tag
  // covers the outline and has to light it too.
  const [hoveredId, setHoveredId] = useState(null);
  // Mouse only: a tap fires enter without a matching leave and would leave the lot lit.
  const hoverProps = (lotId) => ({
    onPointerEnter: (event) => event.pointerType === 'mouse' && setHoveredId(lotId),
    onPointerLeave: () => setHoveredId(null),
  });
  const plane = image.status === 'ready' && box.width > 0 ? fitPlane(box, image, { landscape, focus }) : null;
  // Too many small lots for amounts: tags fall back to the lot number.
  const compact = plane ? !labelsFitAmounts(lots, plane) : false;
  // SVG has no z-index, so the thick outlines go in copies drawn after every lot (hovered, then
  // chosen on top). Reordering the real polygons instead moved the one under the mouse in the
  // DOM, and the outline flickered when crossing between tag and lot.
  const highlighted = [hoveredId !== selectedId && lots.find((lot) => lot.id === hoveredId), lots.find((lot) => lot.id === selectedId)];
  const points = (lot) => lot.outline.map((point) => point.join(',')).join(' ');

  return (
    <div ref={ref} className="lot-map" inert={inactive}>
      {plane && (
        <div
          className={`lot-map__plane${compact ? ' is-compact' : ''}`}
          style={{
            width: plane.width,
            height: plane.height,
            left: plane.left,
            top: plane.top,
            transform: `rotate(${plane.angle}deg)`,
            // Turning around the focused stage's center keeps that stage centered in the box.
            transformOrigin: `${plane.originX * 100}% ${plane.originY * 100}%`,
            // Tags turn back by the same angle so their text stays upright.
            '--counter-angle': `${-plane.angle}deg`,
          }}
        >
          {/* Crop only the photo: tags can extend past a lot at the edge of the stage. */}
          <img src={imageUrl} alt="Plano del loteo" draggable="false" style={{
            '--focus-x': `${plane.originX * 100}%`,
            '--focus-y': `${plane.originY * 100}%`,
          }} />
          {/* 0..1 viewBox stretched over the image: outlines come normalized to it. */}
          <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
            {lots.map((lot) => (
              <polygon key={lot.id} points={points(lot)} onClick={() => onSelect(lot.id)} {...hoverProps(lot.id)} />
            ))}
            {highlighted.map((lot, index) => lot && (
              <polygon key={index} className="is-highlight" points={points(lot)} />
            ))}
          </svg>
          {lots.map((lot) => (
            <button
              key={lot.id}
              type="button"
              className="lot-map__tag"
              aria-pressed={lot.id === selectedId}
              aria-label={`${lot.name}, ${formatInstallment(lot)}`}
              style={{ left: `${lot.label[0] * 100}%`, top: `${lot.label[1] * 100}%` }}
              onClick={() => onSelect(lot.id)}
              {...hoverProps(lot.id)}
            >
              <b>{formatInstallment(lot)}</b>
              <span>{lot.chip}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
