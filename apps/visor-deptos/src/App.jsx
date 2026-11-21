import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import Facade from './components/Facade.jsx';
import FloorPlan, { PlanBase, planAngle } from './components/FloorPlan.jsx';
import { useViewport } from './useViewport.js';
import FloorRail from './components/FloorRail.jsx';
import UnitPanel from './components/UnitPanel.jsx';
import { BuildingContext, STATUS, fetchBuilding, mockBuilding, useBuilding } from './building.js';

const NARROW_QUERY = '(max-width: 720px)';

function useIsNarrow() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(NARROW_QUERY);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    () => window.matchMedia(NARROW_QUERY).matches
  );
}

// Punto en pantalla del frente de un piso de la fachada (para el tooltip).
// Se mide el DOM: con la perspectiva el frente no cae exacto donde diría el
// encuadre 2D.
function floorScreenPoint(id) {
  const box = document.querySelector(`[data-front="${id}"]`).getBoundingClientRect();
  return { left: box.left, centerY: box.top + box.height / 2 };
}

function floorSummary(building, floor) {
  const total = building.unitsOfFloor(floor.id).length;
  if (total === 0) return floor.summary;
  const free = building.availableCount(floor.id);
  return free === 0 ? 'Sin unidades disponibles' : `${free} de ${total} disponibles`;
}

// Sin `?edificio=` se abre la demo (data.js); con `?edificio=<slug o id>`, el
// edificio real de la API.
const BUILDING_ID = new URLSearchParams(window.location.search).get('edificio');

export default function App() {
  const [state, setState] = useState(() => (BUILDING_ID ? { loading: true } : { building: mockBuilding }));

  useEffect(() => {
    if (!BUILDING_ID) return;
    fetchBuilding(BUILDING_ID)
      .then((building) => {
        document.title = building.name;
        setState({ building });
      })
      .catch((error) => setState({ error: error.message }));
  }, []);

  if (!state.building) {
    return (
      <div className="stage stage--status">
        <p className="status-msg glass">{state.error || 'Cargando edificio…'}</p>
      </div>
    );
  }
  if (state.building.floors.length === 0) {
    return (
      <div className="stage stage--status">
        <p className="status-msg glass">Este edificio todavía no tiene pisos cargados.</p>
      </div>
    );
  }
  return (
    <BuildingContext.Provider value={state.building}>
      <Viewer />
    </BuildingContext.Provider>
  );
}

// Exported so design-lab pages can mount it with a building of their own.
export function Viewer() {
  const building = useBuilding();
  const FLOOR_BY_ID = building.floorById;
  const isNarrow = useIsNarrow();
  const [view, setView] = useState('facade');
  const [floorId, setFloorId] = useState(building.defaultFloorId);
  // Plantas montadas: la activa más las que todavía están saliendo. `from` es
  // de dónde entró ('up' | 'down'), o null si se llegó desde la fachada.
  const [plans, setPlans] = useState([{ id: building.defaultFloorId, from: null }]);
  // Cada entrada desde la fachada remonta la planta (re-anima los pines).
  const [entry, setEntry] = useState(0);
  // La primera entrada a un piso es lenta; después todo va más rápido.
  const [quick, setQuick] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState(null);
  const [hover, setHover] = useState(null);
  // The plan comes in with the street at the bottom, like the facade you just
  // left, and only then turns to fit the screen (planAngle). `turned` flips a
  // bit before the zoom settles so it reads as one move, not two.
  const [turned, setTurned] = useState(false);
  const { w: vw, h: vh } = useViewport();
  const angle = turned ? planAngle(building, isNarrow, vw, vh) : 0;

  const floor = FLOOR_BY_ID[floorId];

  const handleHover = useCallback((id) => {
    setHover(id ? { id, ...floorScreenPoint(id) } : null);
  }, []);

  const goToFloor = useCallback(
    (id) => {
      setSelectedUnit(null);
      setHover(null);
      if (view === 'facade') {
        setPlans([{ id, from: null }]);
        setEntry((n) => n + 1);
        setFloorId(id);
        setView('floor');
        setTurned(false);
        return;
      }
      if (id === floorId) return;
      const from = FLOOR_BY_ID[id].index > FLOOR_BY_ID[floorId].index ? 'up' : 'down';
      // Si el piso todavía está saliendo se reutiliza: vuelve desde donde esté.
      setPlans((list) => (list.some((p) => p.id === id) ? list : [...list, { id, from }]));
      setFloorId(id);
    },
    [view, floorId, FLOOR_BY_ID]
  );

  const dropPlan = useCallback((id) => {
    setPlans((list) => list.filter((p) => p.id !== id));
  }, []);

  const backToFacade = useCallback(() => {
    setSelectedUnit(null);
    setQuick(true);
    setView('facade');
    // Turns back while it fades, toward the facade's side.
    setTurned(false);
  }, []);

  // Turn once the plan is mostly in: it starts at --d-plan-in (0.18s) and
  // zooms for --t-plan-in (0.7s); 0.65s overlaps the tail of that settle.
  // Keyed on `entry`, so every way in from the facade turns again.
  useEffect(() => {
    if (view !== 'floor') return;
    const t = setTimeout(() => setTurned(true), 650 * (quick ? 0.9 : 1));
    return () => clearTimeout(t);
  }, [view, entry, quick]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (selectedUnit) setSelectedUnit(null);
      else if (view === 'floor') backToFacade();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedUnit, view, backToFacade]);

  const inFloor = view === 'floor';
  const hoverFloor = hover && FLOOR_BY_ID[hover.id];

  return (
    <div
      className="stage"
      data-view={view}
      data-quick={quick || undefined}
    >
      {/* Una sola definición del rayado de balcones para todas las plantas. */}
      <svg className="svg-defs" aria-hidden="true">
        <defs>
          <pattern id="plan-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="10" stroke="rgba(60,60,60,0.22)" strokeWidth="2" />
          </pattern>
        </defs>
      </svg>

      <PlanBase floor={floor} selectedUnit={inFloor ? selectedUnit : null} isNarrow={isNarrow} angle={angle} />

      <div className="layer layer--facade" inert={inFloor}>
        <Facade view={view} floorId={floorId} hoverId={hover?.id} onHover={handleHover} onEnter={goToFloor} />
      </div>

      <div className="layer layer--floor" inert={!inFloor}>
        {plans.map(({ id, from }) => {
          const item = FLOOR_BY_ID[id];
          const active = id === floorId;
          return (
            <FloorPlan
              key={`${id}-${entry}`}
              floor={item}
              pos={active ? 'in' : item.index > floor.index ? 'up' : 'down'}
              from={from}
              selectedUnit={active ? selectedUnit : null}
              isNarrow={isNarrow}
              angle={angle}
              onSelect={setSelectedUnit}
              onGone={() => dropPlan(id)}
            />
          );
        })}
      </div>

      {!inFloor && hoverFloor && (
        <div className="floor-tip glass" style={{ left: hover.left, top: hover.centerY }}>
          <strong>{hoverFloor.name}</strong>
          <span>{floorSummary(building, hoverFloor)}</span>
        </div>
      )}

      <header className="topbar">
        <button
          type="button"
          className={`icon-btn glass back-btn${inFloor ? ' is-visible' : ''}`}
          aria-label="Volver a la fachada"
          tabIndex={inFloor ? 0 : -1}
          onClick={backToFacade}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="brand glass">
          <span className="brand__mark" />
          <span>{building.name}</span>
        </div>
        {/* In the top-left cluster, not centered: the middle column stays free
            top to bottom for the plan, which is often taller than wide. */}
        <div className={`floor-title glass${inFloor ? ' is-visible' : ''}`} aria-live="polite">
          <strong key={floorId}>{floor.name}</strong>
          <span>{floorSummary(building, floor)}</span>
        </div>
      </header>

      <FloorRail
        activeId={inFloor ? floorId : null}
        hoverId={hover?.id}
        onHover={inFloor ? () => {} : handleHover}
        onPick={goToFloor}
      />

      <UnitPanel unit={selectedUnit} onClose={() => setSelectedUnit(null)} />

      <div className={`hint glass${inFloor ? '' : ' is-visible'}`}>Elegí un piso para ver sus unidades</div>

      <ul className={`legend glass${inFloor && building.unitsOfFloor(floorId).length > 0 ? ' is-visible' : ''}`}>
        {building.statuses.map((key) => (
          <li key={key}>
            <i style={{ background: STATUS[key].color }} />
            {STATUS[key].label}
          </li>
        ))}
      </ul>
    </div>
  );
}
