// Ficha of the picked unit. Desktop: docked right (panelBox in layout.js), full height with
// photos, a card as tall as its content without them. Phone: a sheet from the bottom edge,
// whose height it reports back (onHeight) so the plan can frame the unit above it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { STATUS, useBuilding } from '../building.js';
import { expensasOf } from '../demoExtras.js';
import { panelBox } from '../layout.js';
import { useViewport } from '../useViewport.js';
import UnitGallery from './UnitGallery.jsx';

const m2 = (value) => `${value.toLocaleString('es-AR')} m²`;
const money = ({ amount, currency }) => `${currency} ${amount.toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;

// Line icons for the typology cells, drawn on a 24px grid and stroked in the accent (CSS).
const ICONS = {
  ambientes: <><rect x="3" y="4" width="18" height="16" rx="1.5" /><path d="M12 4v9M12 13h9" /></>,
  dormitorios: <path d="M3 18V8M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" />,
  banos: <path d="M4 12h16v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-2ZM6 12V6a2 2 0 0 1 4 0" />,
  m2: <path d="M4 20 20 4M4 20v-6M4 20h6M20 4v6M20 4h-6" />,
};

function Icon({ name }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[name]}</svg>;
}

// Ambientes, dormitorios and baños as icon cells, skipping what the unit doesn't have.
// No m² cell: the total heads the surface bar right below.
function typologyCells(unit) {
  const out = [];
  if (unit.ambientes != null) out.push(['ambientes', unit.ambientes, unit.ambientes === 1 ? 'Ambiente' : 'Ambientes']);
  if (unit.dormitorios > 0) out.push(['dormitorios', unit.dormitorios, unit.dormitorios === 1 ? 'Dormitorio' : 'Dormitorios']);
  if (unit.banos != null) out.push(['banos', unit.banos, unit.banos === 1 ? 'Baño' : 'Baños']);
  return out;
}

// The parts of the total for the bar: covered, semi-covered, and whatever is left (a patio
// or terrace, which isn't loaded on its own). Each part gets its real share, so a 50 m²
// patio doesn't get drawn as semi-covered. Null when cubierta isn't loaded: some price
// lists only give the total.
function surfaceParts(unit) {
  if (unit.cubierta == null) return null;
  const semi = unit.semi || 0;
  const rest = unit.total - unit.cubierta - semi;
  return [
    ['cubierta', 'Cubierta', unit.cubierta],
    ['semi', 'Semicubierta', semi],
    // Under half a m² is rounding in the price list, not a patio.
    ['descubierta', 'Descubierta', rest >= 0.5 ? rest : 0],
  ].filter(([, , value]) => value > 0);
}

// Total on top, then the bar, so the surface shows up once instead of loose rows. Without
// the split the bar is still there, whole, so every ficha reads the same.
function SurfaceBar({ unit }) {
  const parts = surfaceParts(unit);
  return (
    <div className="unit-surface">
      <div className="unit-surface__top">
        <span>
          <Icon name="m2" />
          Superficie total
        </span>
        <b>{m2(unit.total)}</b>
      </div>
      <div className="unit-surface__bar" aria-hidden="true">
        {parts ? (
          parts.map(([kind, , value]) => (
            <i key={kind} className={`is-${kind}`} style={{ width: `${(value / unit.total) * 100}%` }} />
          ))
        ) : (
          <i className="is-cubierta" style={{ width: '100%' }} />
        )}
      </div>
      <div className="unit-surface__legend">
        {parts ? (
          parts.map(([kind, label, value]) => (
            <span key={kind} className={`is-${kind}`}>
              {label} {m2(Math.round(value * 100) / 100)}
            </span>
          ))
        ) : (
          <span className="is-cubierta">Cubierta y semicubierta, sin desglose</span>
        )}
      </div>
    </div>
  );
}

// Where the price goes on a unit that can't be bought: say so and, on a sold one, point to
// what's left on the same floor instead of a dead end.
function closedMessage(unit, freeOnFloor, floorName) {
  if (unit.status === 'sold') {
    return {
      title: 'Esta unidad ya se vendió',
      text: freeOnFloor > 0
        ? `Quedan ${freeOnFloor} disponible${freeOnFloor === 1 ? '' : 's'} en ${floorName}.`
        : `No quedan unidades disponibles en ${floorName}.`,
    };
  }
  if (unit.status === 'reserved') {
    return { title: 'Unidad reservada', text: 'Si la reserva no se concreta, vuelve a estar disponible.' };
  }
  return null;
}

// Building-wide sale terms (building.sale) as they apply to this unit: delivery and the
// expensas estimated from its size. Shown on any unit, sold ones included.
function saleRows(sale, unit) {
  if (!sale) return [];
  const out = [];
  if (sale.delivery) out.push(['Entrega estimada', sale.delivery]);
  const expensas = expensasOf(sale, unit);
  if (expensas) out.push(['Expensas estimadas', `$ ${expensas.toLocaleString('es-AR')} / mes`]);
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
  const { floorById, sale, availableCount } = useBuilding();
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
  const cells = shown ? typologyCells(shown) : [];
  // Price only on available units: the back already strips it, this also covers the demo.
  const price = shown?.status === 'available' ? shown.price : null;
  const floorName = shown ? floorById[shown.floor].name : '';
  const freeOnFloor = shown ? availableCount(shown.floor) : 0;
  const closed = shown ? closedMessage(shown, freeOnFloor, floorName.toLowerCase()) : null;
  // A sold unit with others free on its floor: the button closes the ficha, which leaves
  // that floor's plan on screen with the free ones in green.
  const toFloor = shown?.status === 'sold' && freeOnFloor > 0;
  const terms = shown ? saleRows(sale, shown) : [];
  // Payment terms only on available units, like the price: on a sold one they'd read as an offer.
  const payment = shown?.status === 'available' ? sale?.payment : null;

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
            {/* Title first and the floor under it, the badge beside the floor line: the top
                row is just the name (and the close button), which is what gave it room. */}
            <header className="unit-panel__head">
              <div className="unit-panel__title">
                <h2>Unidad {shown.code}</h2>
                {!hasPhotos && <CloseButton className="is-flat" onClick={onClose} />}
              </div>
              <div className="unit-panel__sub">
                <span>{floorName}</span>
                <span className="badge" style={{ '--status': STATUS[shown.status].color }}>
                  {STATUS[shown.status].label}
                </span>
              </div>
            </header>

            {/* Price first, alone and big; the per-m² value only when the total is loaded. */}
            {price && (
              <div className="unit-price">
                <strong>{money(price)}</strong>
                {shown.total > 0 && (
                  <span>{money({ ...price, amount: Math.round(price.amount / shown.total) })} / m²</span>
                )}
              </div>
            )}
            {closed && (
              <div className="unit-closed">
                <b>{closed.title}</b>
                <span>{closed.text}</span>
              </div>
            )}

            {cells.length > 0 && (
              <div className="unit-cells">
                {cells.map(([icon, value, label]) => (
                  <div key={icon}>
                    <Icon name={icon} />
                    <b>{value}</b>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            )}

            {shown.total != null && <SurfaceBar unit={shown} />}

            {(terms.length > 0 || payment) && (
              <section className="unit-sale">
                <h3 className="unit-sale__title">Compra</h3>
                {terms.length > 0 && (
                  <dl className="unit-specs">
                    {terms.map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {/* A sentence, not a figure, so it gets its own block instead of a 36px row. */}
                {payment && (
                  <div className="unit-sale__pay">
                    <span>Forma de pago</span>
                    <p>{payment}</p>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Outside the scrolling body, so it's always in reach however long the detail gets. */}
          <div className="unit-panel__foot">
            {toFloor ? (
              <button type="button" className="cta" onClick={onClose}>
                Ver {freeOnFloor === 1 ? 'la disponible' : `las ${freeOnFloor} disponibles`}
              </button>
            ) : (
              <button type="button" className="cta" onClick={() => setContacted(true)}>
                {contacted ? 'Demo: no se envía nada' : `Consultar por la ${shown.code}`}
              </button>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
