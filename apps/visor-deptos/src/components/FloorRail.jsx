// Floor selector. Phone: a horizontal dock along the bottom (PB on the left) that
// scrolls sideways. Desktop: one glass card in the top-left corner with back button,
// building name and what's left on top, then a row per floor; the same on the facade
// and inside a floor. Geometry lives in layout.js (DOCK, RAIL).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBuilding } from '../building.js';
import { RAIL } from '../layout.js';
import BackButton from './BackButton.jsx';

// "3 disponibles" / "1 disponible" / "Sin disponibles". Short on purpose: at the card's
// 184px anything longer (floor name, "de 40") wraps to two or three lines.
const freeText = (n) => (n === 0 ? 'Sin disponibles' : `${n} disponible${n === 1 ? '' : 's'}`);

// "Planta baja" for the ground floor, "Piso 10" for the rest. The short label is what
// the API gives ("PB", "10"); a floor whose label isn't a number keeps its own name.
const rowName = (floor) => (/^pb$/i.test(floor.label) ? 'Planta baja' : /^\d+$/.test(floor.label) ? `Piso ${floor.label}` : floor.name);

function Pill({ floor, active, free, onPick }) {
  return (
    <button
      type="button"
      className={`floor-pill${active ? ' is-active' : ''}${free ? ' has-free' : ''}`}
      aria-current={active || undefined}
      title={free ? `${free} disponibles` : undefined}
      onClick={() => onPick(floor.id)}
    >
      <span className="floor-pill__face">{floor.label}</span>
    </button>
  );
}

// Phone dock. `hidden` while a unit's ficha covers the bottom of the screen.
function Dock({ floors, activeId, hidden, onPick, availableCount }) {
  const ref = useRef(null);
  // Brings the floor you're on to the middle of the strip (it can be off-screen
  // on a tall building). Without an active floor the strip stays where it was.
  useLayoutEffect(() => {
    const track = ref.current;
    const pill = track?.querySelector('.is-active');
    if (pill) track.scrollTo({ left: pill.offsetLeft - (track.clientWidth - pill.offsetWidth) / 2, behavior: 'smooth' });
  }, [activeId]);

  return (
    <nav ref={ref} className={`dock glass${hidden ? ' is-hidden' : ''}`} aria-label="Pisos" inert={hidden}>
      {floors.map((floor) => (
        <Pill
          key={floor.id}
          floor={floor}
          active={floor.id === activeId}
          free={availableCount(floor.id)}
          onPick={onPick}
        />
      ))}
    </nav>
  );
}

// Desktop card, top floor first. Hovering a row on the facade lights that floor and
// shows its tip (App.jsx), same as hovering the floor itself.
function SideRail({ activeId, hoverId, backLabel, onBack, onHover, onPick }) {
  const { name, floors, units, availableCount } = useBuilding();
  // Row under the pointer, tracked here and not with :hover. Each row fading its own
  // background meant two rows half-lit at once on the glass card, and Chrome now and
  // then showed the old one lit again while the pointer was already on the next.
  const [pointerId, setPointerId] = useState(null);
  const topDown = [...floors].reverse();
  const activeIndex = topDown.findIndex((floor) => floor.id === activeId);
  // On the facade a floor hovered on the tower lights its row too (hoverId from App).
  const hoverIndex = topDown.findIndex((floor) => floor.id === (pointerId ?? hoverId));
  const hoverOn = hoverIndex >= 0 && hoverIndex !== activeIndex;
  // Where the hover background was last shown, and whether it was on in the last commit.
  // Off it stays parked on its last row while it fades; turning on it appears in place
  // (`is-jump` skips the slide) instead of sliding in from wherever it was parked.
  const [parked, setParked] = useState({ index: 0, on: false });
  useEffect(() => {
    setParked((p) => ({ index: hoverOn ? hoverIndex : p.index, on: hoverOn }));
  }, [hoverOn, hoverIndex]);
  const inFloor = activeId != null;
  // Inside a floor, what's left on it (the gold row already says which floor);
  // on the facade, what's left in the whole building.
  const free = inFloor ? availableCount(activeId) : units.filter((u) => u.status === 'available').length;

  return (
    <nav
      className="rail glass"
      aria-label="Pisos"
      // Size and place from RAIL, which the plan camera and the legend also read.
      style={{
        left: RAIL.x,
        top: RAIL.top,
        width: RAIL.w,
        padding: RAIL.pad,
        '--rail-head-h': `${RAIL.head}px`,
        '--rail-label-h': `${RAIL.label}px`,
        '--rail-item-h': `${RAIL.item}px`,
        '--rail-gap': `${RAIL.gap}px`,
      }}
      onMouseLeave={() => {
        setPointerId(null);
        onHover(null);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) onHover(null);
      }}
    >
      <header className="rail__head">
        <BackButton shown={inFloor} label={backLabel} onClick={onBack} />
        <div className="rail__name">
          <strong title={name}>{name}</strong>
          {/* Keyed by the text so it fades in again whenever it changes. */}
          <small key={free} aria-live="polite">
            {freeText(free)}
          </small>
        </div>
      </header>
      <span className="rail__label">Pisos</span>
      <div className="rail__list">
        {/* One background for the active floor that slides between rows; none on the facade. */}
        {activeIndex >= 0 && <span className="rail__indicator" style={{ '--i': activeIndex }} />}
        {/* Same idea for the hover: one white background that slides to the row under the
            pointer, so only one row is ever lit. Hidden over the active row (it's gold). */}
        <span
          className={`rail__hover${hoverOn ? ' is-on' : ''}${hoverOn && !parked.on ? ' is-jump' : ''}`}
          style={{ '--i': hoverOn ? hoverIndex : parked.index }}
        />
        {topDown.map((floor) => {
          const count = availableCount(floor.id);
          return (
            <button
              key={floor.id}
              type="button"
              className={`rail__item${activeId === floor.id ? ' is-active' : ''}`}
              aria-current={activeId === floor.id || undefined}
              onMouseEnter={() => {
                setPointerId(floor.id);
                onHover(floor.id);
              }}
              onFocus={() => onHover(floor.id)}
              onClick={() => onPick(floor.id)}
            >
              <span className="rail__floor">{rowName(floor)}</span>
              {/* Floors with nothing left stay clean: no "0", no grey chip. */}
              {count > 0 && (
                <span className="rail__chip" aria-label={freeText(count)}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export default function FloorRail({ isNarrow, activeId, hoverId, hidden, backLabel, onBack, onHover, onPick }) {
  const { floors, availableCount } = useBuilding();
  if (isNarrow) {
    return <Dock floors={floors} activeId={activeId} hidden={hidden} onPick={onPick} availableCount={availableCount} />;
  }
  return (
    <SideRail
      activeId={activeId}
      hoverId={hoverId}
      backLabel={backLabel}
      onBack={onBack}
      onHover={onHover}
      onPick={onPick}
    />
  );
}
