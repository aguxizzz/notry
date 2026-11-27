import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import Facade from './components/Facade.jsx';
import FloorPlan, { PlanBase, planAngle } from './components/FloorPlan.jsx';
import FloorRail from './components/FloorRail.jsx';
import BackButton from './components/BackButton.jsx';
import UnitPanel from './components/UnitPanel.jsx';
import { BuildingContext, STATUS, fetchBuilding, mockBuilding, useBuilding } from './building.js';
import { saleFor } from './demoExtras.js';
import { NARROW_QUERY, RAIL, railHeight } from './layout.js';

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
  // The tip goes right of the tower, away from the floor rail on the left.
  return { left: box.right, centerY: box.top + box.height / 2 };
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
// Sale terms for the ficha: none for now unless `?ejemplo=1` asks for the made-up ones.
const SALE = saleFor();

export default function App() {
  const [state, setState] = useState(() =>
    BUILDING_ID ? { loading: true } : { building: { ...mockBuilding, sale: SALE } }
  );

  useEffect(() => {
    if (!BUILDING_ID) return;
    fetchBuilding(BUILDING_ID)
      .then((building) => {
        document.title = building.name;
        setState({ building: { ...building, sale: SALE } });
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
  // Phone sheet height, measured by UnitPanel: the plan frames the unit above it.
  const [sheetH, setSheetH] = useState(0);
  // The plan's turn on screen is fixed per building and layout (planAngle): it
  // comes in already lying along the screen, with no turn while it's drawn.
  const angle = planAngle(building, isNarrow);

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
  }, []);

  // One step back: from a unit to its floor, from a floor to the facade.
  // Shared by the top bar's back button and Escape.
  const goBack = useCallback(() => {
    if (selectedUnit) setSelectedUnit(null);
    else if (view === 'floor') backToFacade();
  }, [selectedUnit, view, backToFacade]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') goBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goBack]);

  const inFloor = view === 'floor';
  const hoverFloor = hover && FLOOR_BY_ID[hover.id];
  const backLabel = selectedUnit ? 'Volver al piso' : 'Volver a la fachada';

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

      <PlanBase selectedUnit={inFloor ? selectedUnit : null} isNarrow={isNarrow} angle={angle} sheetH={sheetH} frame={floor.frame} />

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
              sheetH={sheetH}
              frame={floor.frame}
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

      {/* Phone only: one strip with back, building name and, inside a floor, which floor
          and what's left (PHONE_TOPBAR in layout.js). On desktop all of it lives at the
          head of the floor card (FloorRail). */}
      {isNarrow && (
        <header className={`topbar glass${inFloor ? ' is-in' : ''}`}>
          <BackButton shown={inFloor} label={backLabel} onClick={goBack} />
          <strong className="topbar__name">{building.name}</strong>
          {/* Keyed by floor so the text fades in again on every floor change. */}
          <span className="topbar__floor" key={floorId} aria-live="polite">
            {floor.name} · {floorSummary(building, floor)}
          </span>
        </header>
      )}

      <FloorRail
        isNarrow={isNarrow}
        activeId={inFloor ? floorId : null}
        hoverId={inFloor ? null : hover?.id}
        // On the phone the ficha takes the bottom of the screen, dock included.
        hidden={isNarrow && !!selectedUnit}
        backLabel={backLabel}
        onBack={goBack}
        onHover={inFloor ? () => {} : handleHover}
        onPick={goToFloor}
      />

      <UnitPanel unit={selectedUnit} onClose={() => setSelectedUnit(null)} onHeight={setSheetH} />

      <div className={`hint glass${inFloor ? '' : ' is-visible'}`}>Elegí un piso para ver sus unidades</div>

      {/* Made-up sale terms (?ejemplo=1) are flagged for as long as a ficha shows them:
          bottom left on desktop, away from the ficha; on the phone, where the legend was. */}
      {building.sale?.example && (
        <div className={`sample-note glass${selectedUnit ? ' is-visible' : ''}`} aria-hidden={!selectedUnit}>
          Valores de ejemplo
        </div>
      )}

      {/* Desktop: stacked right under the floor card, so it starts where the card ends.
          Phone: a row under the top bar, gone while the ficha is open. */}
      <ul
        className={`legend glass${inFloor && building.unitsOfFloor(floorId).length > 0 && !(isNarrow && selectedUnit) ? ' is-visible' : ''}`}
        style={{ '--legend-top': `${RAIL.top + railHeight(building.floors.length) + 8}px` }}
      >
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
