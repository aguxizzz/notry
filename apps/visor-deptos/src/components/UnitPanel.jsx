// Ficha of the picked unit. Desktop: docked right (panelBox in layout.js), full height with
// photos, a card as tall as its content without them. Phone: a sheet from the bottom edge,
// whose height it reports back (onHeight) so the plan can frame the unit above it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { STATUS, useBuilding } from '../building.js';
import { panelBox } from '../layout.js';
import { useViewport } from '../useViewport.js';
import UnitGallery from './UnitGallery.jsx';

const m2 = (value) => `${value.toLocaleString('es-AR')} m²`;
const money = ({ amount, currency }) => `${currency} ${amount.toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;

// The three figures people look for first (price first), skipping the ones a unit doesn't have.
// Price only on available units: the back already strips it, this also covers the demo.
function keyFigures(unit) {
  const out = [];
  if (unit.price && unit.status === 'available') out.push(['Precio', money(unit.price), 'price']);
  if (unit.ambientes != null) out.push(['Ambientes', unit.ambientes]);
  if (unit.total != null) out.push(['Superficie', m2(unit.total)]);
  return out;
}

// The rest, as name → value rows. Surface total is already up in the figures.
function specRows(unit) {
  const out = [];
  if (unit.cubierta != null) out.push(['Superficie cubierta', m2(unit.cubierta)]);
  if (unit.semi > 0) out.push(['Superficie semicubierta', m2(unit.semi)]);
  if (unit.dormitorios > 0) out.push(['Dormitorios', unit.dormitorios]);
  if (unit.banos != null) out.push(['Baños', unit.banos]);
  return out;
}

function CloseButton({ className, onClick }) {
  return (
    <button type="button" className={`round-btn ${className}`} aria-label="Cerrar ficha" onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}

export default function UnitPanel({ unit, onClose, onHeight }) {
  const { floorById } = useBuilding();
  const { w } = useViewport();
  // Keeps the last unit so the content doesn't vanish while the panel slides out.
  const [shown, setShown] = useState(unit);
  if (unit && unit !== shown) setShown(unit);

  const [contacted, setContacted] = useState(false);
  useEffect(() => {
    if (!contacted) return undefined;
    const timer = setTimeout(() => setContacted(false), 2200);
    return () => clearTimeout(timer);
  }, [contacted]);

  // Reports the rendered height on every change (other unit, rotation, fonts loading).
  // Only the phone camera uses it; on desktop the width is what matters, and that's fixed.
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !onHeight) return undefined;
    const ro = new ResizeObserver(() => onHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [onHeight]);

  const open = !!unit;
  const hasPhotos = shown?.images?.length > 0;
  const box = panelBox(w);
  const figures = shown ? keyFigures(shown) : [];
  const specs = shown ? specRows(shown) : [];

  return (
    <aside
      ref={ref}
      className={`unit-panel${hasPhotos ? ' has-photos' : ''}${open ? ' is-open' : ''}`}
      style={{ '--panel-w': `${box.w}px`, '--panel-top': `${box.top}px` }}
      aria-hidden={!open}
      inert={!open}
    >
      {shown && (
        // Keyed by unit so the content plays its entrance again when switching units.
        <div className="unit-panel__inner" key={shown.id}>
          {/* With photos the close button rides on the photo; without, it sits by the title. */}
          {hasPhotos && (
            <div className="unit-panel__media">
              <UnitGallery images={shown.images} />
              <CloseButton className="unit-panel__close" onClick={onClose} />
            </div>
          )}

          <div className="unit-panel__body">
            <header className="unit-panel__head">
              <div>
                <span className="unit-panel__eyebrow">{floorById[shown.floor].name}</span>
                <h2>Unidad {shown.code}</h2>
              </div>
              <span className="badge" style={{ '--status': STATUS[shown.status].color }}>
                {STATUS[shown.status].label}
              </span>
              {!hasPhotos && <CloseButton className="is-flat" onClick={onClose} />}
            </header>

            {figures.length > 0 && (
              <dl className="unit-figures">
                {figures.map(([label, value, kind]) => (
                  <div key={label} className={kind === 'price' ? 'is-price' : undefined}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {specs.length > 0 && (
              <dl className="unit-specs">
                {specs.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {/* Outside the scrolling body, so it's always in reach however long the detail gets. */}
          <div className="unit-panel__foot">
            <button type="button" className="cta" onClick={() => setContacted(true)}>
              {contacted ? 'Demo: no se envía nada' : 'Contactar'}
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
