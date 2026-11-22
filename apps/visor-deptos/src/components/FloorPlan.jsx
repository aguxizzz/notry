import { useId, useLayoutEffect, useRef } from 'react';
import { STATUS, useBuilding } from '../building.js';
import { useViewport } from '../useViewport.js';
import { DOCK_SPACE, PANEL, PHONE_LEGEND, PHONE_TOPBAR, RAIL, panelBox } from '../layout.js';

// Screen rects (px) left free by the floating UI, for framing the whole floor.
// Desktop: full height, everything right of the floor card (the legend sits under it).
// Mobile: between the legend row under the top bar and the floor dock.
// Kept as a list so a layout can offer more than one candidate (the biggest fit wins).
const PLAN_LEFT = RAIL.x + RAIL.w + 16;
const PLAN_TOP = 16;
function homeRects(isNarrow, W, H) {
  if (isNarrow) return [{ left: 8, right: W - 8, top: PHONE_LEGEND.top + PHONE_LEGEND.h + 8, bottom: H - DOCK_SPACE }];
  return [{ left: PLAN_LEFT, right: W - 16, top: PLAN_TOP, bottom: H - 16 }];
}

// Scale and target center (in viewBox units, relative to the "meet" mapping)
// that fit `box` into the screen rect `free`, filling `fill` of it. Turned a
// quarter (`angle` ±90) the box swaps width and height on screen.
function fit(box, free, W, H, PLAN, fill, angle = 0) {
  // px de pantalla por unidad del viewBox (preserveAspectRatio "meet").
  const k = Math.min(W / PLAN.width, H / PLAN.height);
  const freeW = Math.max(free.right - free.left, 120);
  const freeH = Math.max(free.bottom - free.top, 120);
  const [bw, bh] = angle % 180 ? [box.h, box.w] : [box.w, box.h];
  return {
    scale: Math.min((freeW * fill) / (bw * k), (freeH * fill) / (bh * k)),
    targetX: PLAN.width / 2 + (free.left + freeW / 2 - W / 2) / k,
    targetY: PLAN.height / 2 + (free.top + freeH / 2 - H / 2) / k,
  };
}

// Always the same list of functions (rotate included, even at 0°): CSS only
// interpolates function by function when both ends match, so the turn animates
// as a real rotation around the box center instead of a skewed matrix blend.
function toCss(box, { scale, targetX, targetY }, angle = 0) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return `translate(${targetX}px, ${targetY}px) scale(${scale}) rotate(${angle}deg) translate(${-cx}px, ${-cy}px)`;
}

// Street depth as fractions of the building's width (see Street): sidewalk,
// then road. Framing reaches down to the street's name, past the lane line, so
// the floating UI (rail, legend) can't cover it.
const STREET = { walk: 0.05, road: 0.16 };
const STREET_REACH = STREET.walk + STREET.road * 0.75;

// `box` grown at the bottom (the front: building.js lines every floor's front
// up there) by the part of the street that has to stay in view.
function withStreet(box, PLAN, street) {
  return street ? { ...box, h: box.h + PLAN.w * STREET_REACH } : box;
}

// How much the plan is turned on screen. The data keeps the street at the bottom
// (matching the facade); if the building allows it (`fitTurn`, ±90) it's turned
// so it lies along the screen's long side: horizontal on desktop, upright on the
// phone (narrow = portrait). Judged on all floors at once, so changing floors
// never re-turns. Fixed per layout: no turning animation once it's in.
export function planAngle(building, isNarrow = false) {
  const { fitTurn, plan: PLAN, street } = building;
  if (!fitTurn) return 0;
  const box = withStreet(PLAN, PLAN, street);
  const tall = box.h > box.w;
  return tall !== isNarrow ? fitTurn : 0;
}

// Camera of the 2D plan, as a transform over the viewBox.
// Without a unit it fills the free area with `frame`: the active floor's framing
// box (building.js frameFloors), the same for all typical floors so the street,
// which rides this camera, stays put between them. Only an oversized floor (a
// ground floor reaching the back of the lot) zooms out to the whole building.
// Without `frame` (the mock demo) it's PLAN's box, the union of every floor.
// With a unit it frames that unit in the area the unit ficha leaves free: it
// covers the right (desktop, with the floor column on the left) or the bottom
// (mobile, a sheet over the dock).
// `angle`: the plan's turn on screen (see planAngle), kept while picking units.
// `street`: the building's street, framed along with the floor (not with a unit).
// `sheetH`: the phone sheet's measured height (it follows its content); 0 until known.
export function cameraFor(unit, isNarrow, PLAN, W, H, { angle = 0, street = null, sheetH = 0, frame = null } = {}) {
  if (!unit) {
    const box = withStreet(frame || PLAN, PLAN, street);
    const best = homeRects(isNarrow, W, H)
      .map((free) => fit(box, free, W, H, PLAN, 0.94, angle))
      .reduce((a, b) => (b.scale > a.scale ? b : a));
    // Capped so a tiny plan isn't blown up into a blur of pixels.
    return toCss(box, { ...best, scale: Math.min(best.scale, 3) }, angle);
  }
  const { points } = unit.shape;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const box = { x: Math.min(...xs), y: Math.min(...ys) };
  box.w = Math.max(...xs) - box.x;
  box.h = Math.max(...ys) - box.y;

  // Desktop: same strip with or without photos. The photo-less card floats over the plan
  // instead of cutting it, but the unit still has to sit clear of it.
  const free = isNarrow
    ? { left: 8, right: W - 8, top: PHONE_TOPBAR.bottom + 8, bottom: H - (sheetH || H * 0.56) - 8 }
    : { left: PLAN_LEFT, right: W - PANEL.margin - panelBox(W).w - PANEL.air, top: PLAN_TOP, bottom: H - 16 };
  const unitFit = fit(box, free, W, H, PLAN, 0.82, angle);
  return toCss(box, { ...unitFit, scale: Math.min(Math.max(unitFit.scale, 1), 4) }, angle);
}

function Core() {
  const steps = Array.from({ length: 9 }, (_, i) => 648 + i * 18);
  return (
    <g className="plan-core">
      <rect className="plan-void" x="600" y="440" width="260" height="120" />
      <rect className="plan-core__box" x="640" y="230" width="160" height="100" />
      {steps.map((x) => (
        <line key={x} x1={x} y1="230" x2={x} y2="330" />
      ))}
      <rect className="plan-core__box" x="880" y="250" width="72" height="80" />
      <line x1="880" y1="250" x2="952" y2="330" />
      <line x1="952" y1="250" x2="880" y2="330" />
      <text className="plan-label" x="800" y="395">PALIER</text>
    </g>
  );
}

// Sin `onSelect` la unidad es solo dibujo, sin pin ni clic.
// `overImage`: va sobre la imagen real del piso, así que no se rellena.
function Unit({ unit, index, selected, dimmed, overImage, pinScale, onSelect }) {
  const { shape } = unit;
  const [px, py] = shape.pin;
  const { balcony, walls = [] } = shape;
  const tagW = Math.max(44, 16 + unit.code.length * 10);
  const interactive = onSelect
    ? {
        role: 'button',
        tabIndex: 0,
        'aria-label': `Unidad ${unit.code}, ${STATUS[unit.status].label}`,
        onClick: () => onSelect(unit),
        onKeyDown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(unit);
          }
        },
      }
    : {};

  return (
    <g
      className={`plan-unit plan-unit--${unit.status}${overImage ? ' plan-unit--image' : ''}${selected ? ' is-selected' : ''}${dimmed ? ' is-dimmed' : ''}`}
      style={{ '--status': STATUS[unit.status].color, '--i': index }}
      {...interactive}
    >
      <polygon className="plan-unit__fill" points={shape.points.map((p) => p.join(',')).join(' ')} />
      {balcony && <rect className="plan-unit__balcony" x={balcony.x} y={balcony.y} width={balcony.w} height={balcony.h} />}
      {walls.map(([x1, y1, x2, y2]) => (
        <line key={`${x1}-${y1}-${x2}-${y2}`} className="plan-unit__wall" x1={x1} y1={y1} x2={x2} y2={y2} />
      ))}
      <polygon className="plan-unit__outline" points={shape.points.map((p) => p.join(',')).join(' ')} />
      {onSelect && (
        <g className="plan-pin" transform={`translate(${px} ${py}) scale(${pinScale})`}>
          {/* Undoes the camera's turn (--upright, set on .plan-camera) so the
              code reads straight whichever way the plan is turned. */}
          <g className="plan-pin__upright">
            <g className="plan-pin__pop">
              <circle className="plan-pin__halo" r="22" />
              <circle className="plan-pin__dot" r="13" />
              <rect className="plan-pin__tag" x={-tagW / 2} y="22" width={tagW} height="24" rx="6" />
              <text className="plan-pin__text" y="39">{unit.code}</text>
            </g>
          </g>
        </g>
      )}
    </g>
  );
}

function Zones({ zones }) {
  return zones.map((zone) => (
    <g key={zone.label} className={`plan-zone${zone.water ? ' plan-zone--water' : ''}`}>
      <rect x={zone.x} y={zone.y} width={zone.w} height={zone.h} />
      <text className="plan-label" x={zone.x + zone.w / 2} y={zone.labelY ?? zone.y + zone.h / 2 + 6}>
        {zone.label.toUpperCase()}
      </text>
    </g>
  ));
}

// Forma de la losa de un piso: su contorno si lo tiene, si no la caja de su
// huella (o la de todo el edificio). `dx`/`dy` la corren, para la sombra.
function SlabShape({ floor, plan, className, dx = 0, dy = 0 }) {
  if (floor?.shape) {
    return <polygon className={className} points={floor.shape.map(([x, y]) => `${x + dx},${y + dy}`).join(' ')} />;
  }
  const box = floor?.footprint || plan;
  return <rect className={className} x={box.x + dx} y={box.y + dy} width={box.w} height={box.h} />;
}

// Losa + contenido de un piso, para la planta interactiva.
// Un edificio real trae la imagen de cada piso; la demo dibuja la planta a mano
// (núcleo, zonas, balcones).
export function PlanArt({ floor, selectedUnit = null, onSelect }) {
  const { plan: PLAN, demo, pinScale, unitsOfFloor } = useBuilding();
  const units = unitsOfFloor(floor.id);
  const { image, shape } = floor;
  const slab = floor.footprint || PLAN;
  // Al cambiar de piso hay dos plantas montadas a la vez (la que entra y la que
  // sale): cada una necesita su propio id de recorte. Sin los «:» de useId, que algunos
  // navegadores no aceptan dentro de url(#…).
  const clipId = `slab-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;
  const picture = image && (
    <image
      href={image.href}
      width={image.width}
      height={image.height}
      transform={image.transform}
      preserveAspectRatio="none"
    />
  );
  return (
    <>
      <SlabShape floor={floor} plan={PLAN} className="plan-slab" />
      {picture &&
        (shape ? (
          // Recorte con el contorno: patios y márgenes del render quedan afuera.
          <>
            <clipPath id={clipId}>
              <SlabShape floor={floor} plan={PLAN} />
            </clipPath>
            <g clipPath={`url(#${clipId})`}>{picture}</g>
          </>
        ) : (
          // El <svg> anidado recorta la imagen a la caja de la huella del piso.
          <svg x={slab.x} y={slab.y} width={slab.w} height={slab.h} viewBox={`${slab.x} ${slab.y} ${slab.w} ${slab.h}`}>
            {picture}
          </svg>
        ))}
      {floor.zones && <Zones zones={floor.zones} />}
      {demo && floor.kind !== 'roof' && <Core />}
      {units.map((unit, i) => (
        <Unit
          key={unit.id}
          unit={unit}
          index={i}
          selected={selectedUnit?.id === unit.id}
          dimmed={!!selectedUnit && selectedUnit.id !== unit.id}
          overImage={!!image}
          pinScale={pinScale}
          onSelect={onSelect}
        />
      ))}
    </>
  );
}

// Manzana alrededor de la planta. Va en una capa aparte, debajo de las
// plantas: es igual en todos los pisos, así que no se mueve al cambiar de
// piso, pero sigue a la cámara cuando se elige una unidad.
// The street along the front (the bottom edge of the plan: building.js lines
// every floor's front up there). Part of the plan, so it turns with the camera:
// watching it slide to the side is what makes the turn read as walking around.
// Sizes are fractions of the building's width so any plan scale works.
function Street({ plan, name }) {
  const front = plan.y + plan.h;
  const span = plan.w;
  const walk = span * STREET.walk;
  const road = span * STREET.road;
  // Long enough to run off screen at any zoom (the root <svg> only clips to
  // the window, not to the viewBox).
  const x0 = plan.x - span * 4;
  const len = span * 9;
  const mid = front + walk + road / 2;
  return (
    <g className="plan-street">
      <rect className="plan-street__walk" x={x0} y={front} width={len} height={walk} />
      <rect className="plan-street__road" x={x0} y={front + walk} width={len} height={road} />
      <line className="plan-street__curb" x1={x0} y1={front + walk} x2={x0 + len} y2={front + walk} />
      <line className="plan-street__lane" x1={x0} y1={mid} x2={x0 + len} y2={mid} />
      <text
        className="plan-street__name"
        x={plan.x + plan.w / 2}
        y={mid - road * 0.14}
        style={{ fontSize: road * 0.2 }}
      >
        {name.toUpperCase()}
      </text>
    </g>
  );
}

// The base follows the same camera as the active plan (`frame`: its framing box).
export function PlanBase({ selectedUnit, isNarrow, angle = 0, sheetH = 0, frame = null }) {
  const { plan: PLAN, demo, street } = useBuilding();
  const { w, h } = useViewport();
  return (
    <svg
      className="plan-base"
      viewBox={`0 0 ${PLAN.width} ${PLAN.height}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <g className="plan-camera" style={{ transform: cameraFor(selectedUnit, isNarrow, PLAN, w, h, { angle, street, sheetH, frame }) }}>
        {street && <Street plan={PLAN} name={street} />}
        {demo && (
          <>
            <rect className="plan-context" x="330" y="-40" width="330" height="170" />
            <rect className="plan-context" x="1090" y="-40" width="220" height="240" />
            <rect className="plan-context" x="380" y="560" width="170" height="260" />
            <rect className="plan-context" x="1110" y="560" width="300" height="260" />
          </>
        )}
      </g>
    </svg>
  );
}

// `pos` es dónde está la planta respecto del piso activo: 'in' (es el activo),
// 'up' o 'down' (fuera de cuadro). Al ser una transición y no un keyframe, se
// puede cambiar de piso a mitad de camino. `from` es desde dónde entra al
// montarse ('up' | 'down'), o null si se llegó desde la fachada. `frame` es la
// caja de encuadre del piso activo, no la de este: las plantas que salen siguen
// la misma cámara que la calle mientras se desvanecen.
export default function FloorPlan({ floor, pos, from, selectedUnit, isNarrow, angle = 0, sheetH = 0, frame = null, onSelect, onGone }) {
  const { plan: PLAN, street } = useBuilding();
  const { w, h } = useViewport();
  const exiting = pos !== 'in';

  // Entrada al montarse: se pinta un instante en la posición de origen y se
  // suelta a la real para que corra la transición. Se hace a mano (y no con
  // @starting-style) para cubrir navegadores viejos.
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!from || !el) return;
    const target = el.dataset.pos;
    el.dataset.pos = from;
    el.getBoundingClientRect(); // fuerza el cálculo de estilos en el origen
    el.dataset.pos = target;
    // Solo al montar: `from` no cambia durante la vida de la planta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <svg
      ref={ref}
      className="plan"
      data-pos={pos}
      data-from={from || undefined}
      style={{ zIndex: floor.index + 1 }}
      viewBox={`0 0 ${PLAN.width} ${PLAN.height}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden={exiting || undefined}
      onTransitionEnd={(e) => {
        if (exiting && e.target === e.currentTarget && e.propertyName === 'opacity') onGone?.();
      }}
    >
      <g
        className="plan-camera"
        style={{
          transform: cameraFor(exiting ? null : selectedUnit, isNarrow, PLAN, w, h, { angle, street, sheetH, frame }),
          '--upright': `${-angle}deg`,
        }}
      >
        {/* Con contorno la sombra lo sigue (cae dentro de los patios); sin él, la
            caja de todo el edificio, como siempre. */}
        <SlabShape floor={floor.shape ? floor : null} plan={PLAN} className="plan-shadow" dx={10} dy={16} />
        <PlanArt floor={floor} selectedUnit={selectedUnit} onSelect={onSelect} />
      </g>
    </svg>
  );
}
