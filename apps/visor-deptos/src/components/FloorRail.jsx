// Floor selector. Phone: a horizontal dock along the bottom (PB on the left) that
// scrolls sideways. Desktop: a glass rail titled "Pisos" on the left under the top bar,
// the same on the facade and inside a floor. Geometry lives in layout.js (DOCK, RAIL).
import { useLayoutEffect, useRef } from 'react';
import { useBuilding } from '../building.js';
import { RAIL } from '../layout.js';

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

// Desktop rail, top floor first. Hovering a row on the facade lights that floor and
// shows its tip (App.jsx), same as hovering the floor itself.
function SideRail({ activeId, hoverId, onHover, onPick }) {
  const { floors, availableCount } = useBuilding();
  const topDown = [...floors].reverse();
  const activeIndex = topDown.findIndex((floor) => floor.id === activeId);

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
        '--rail-title-h': `${RAIL.title}px`,
        '--rail-item-h': `${RAIL.item}px`,
        '--rail-gap': `${RAIL.gap}px`,
      }}
      onMouseLeave={() => onHover(null)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) onHover(null);
      }}
    >
      <span className="rail__title">Pisos</span>
      <div className="rail__list">
        {/* One background for the active floor that slides between rows; none on the facade. */}
        {activeIndex >= 0 && <span className="rail__indicator" style={{ '--i': activeIndex }} />}
        {topDown.map((floor) => {
          const free = availableCount(floor.id);
          return (
            <button
              key={floor.id}
              type="button"
              className={`rail__item${activeId === floor.id ? ' is-active' : ''}${hoverId === floor.id ? ' is-hover' : ''}`}
              aria-current={activeId === floor.id || undefined}
              onMouseEnter={() => onHover(floor.id)}
              onFocus={() => onHover(floor.id)}
              onClick={() => onPick(floor.id)}
            >
              <span>{floor.label}</span>
              {free > 0 && <span className="rail__dot" title={`${free} disponibles`} />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export default function FloorRail({ isNarrow, activeId, hoverId, hidden, onHover, onPick }) {
  const { floors, availableCount } = useBuilding();
  if (isNarrow) {
    return <Dock floors={floors} activeId={activeId} hidden={hidden} onPick={onPick} availableCount={availableCount} />;
  }
  return <SideRail activeId={activeId} hoverId={hoverId} onHover={onHover} onPick={onPick} />;
}
