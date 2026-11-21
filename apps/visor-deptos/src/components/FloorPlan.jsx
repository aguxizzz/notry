import { useId, useLayoutEffect, useRef } from 'react';
import { STATUS, useBuilding } from '../building.js';
import { useViewport } from '../useViewport.js';

// Screen rects (px) left free by the floating UI, for framing the whole floor.
// Desktop gives two candidates and keeps whichever fits the plan bigger:
//   tall: full height, but narrow enough to clear the top-left cluster (back,
//         brand, floor title) and the bottom-left legend — suits tall plans;
//   wide: between the side UI, but clear of the top and bottom rows.
// Mobile: the rail on the right and the topbar/legend rows.
function homeRects(isNarrow, W, H) {
  if (isNarrow) return [{ left: 8, right: W - 92, top: 60, bottom: H - 56 }];
  // ~480px is how far right the top-left cluster reaches with a long title.
  const half = Math.max(W / 2 - 480, 120);
  return [
    { left: W / 2 - half, right: W / 2 + half, top: 16, bottom: H - 16 },
    { left: 136, right: W - 136, top: 76, bottom: H - 76 },
  ];
}

// Scale and target center (in viewBox units, relative to the "meet" mapping)
// that fit `box` into the screen rect `free`, filling `fill` of it.
function fit(box, free, W, H, PLAN, fill) {
  // px de pantalla por unidad del viewBox (preserveAspectRatio "meet").
  const k = Math.min(W / PLAN.width, H / PLAN.height);
  const freeW = Math.max(free.right - free.left, 120);
  const freeH = Math.max(free.bottom - free.top, 120);
  return {
    scale: Math.min((freeW * fill) / (box.w * k), (freeH * fill) / (box.h * k)),
    targetX: PLAN.width / 2 + (free.left + freeW / 2 - W / 2) / k,
    targetY: PLAN.height / 2 + (free.top + freeH / 2 - H / 2) / k,
  };
}

function toCss(box, { scale, targetX, targetY }) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return `translate(${targetX - cx * scale}px, ${targetY - cy * scale}px) scale(${scale})`;
}

// Camera of the 2D plan, as a transform over the viewBox.
// Without a unit it fills the free area with this floor's own footprint,
// instead of the whole canvas (where every floor's front is aligned to the
// bottom edge, so it sat low and small). Each floor gets its own zoom: framing
// the box of all floors left shorter floors with empty bands above and below,
// at the cost of floors of different length showing at slightly different sizes.
// With a unit it frames that unit in the area the unit panel leaves free: it
// covers the left (desktop) or the bottom half (mobile), the rail the right.
export function cameraFor(unit, isNarrow, PLAN, W, H, floor) {
  if (!unit) {
    const box = floor?.footprint || PLAN;
    const best = homeRects(isNarrow, W, H)
      .map((free) => fit(box, free, W, H, PLAN, 0.94))
      .reduce((a, b) => (b.scale > a.scale ? b : a));
    // Capped so a tiny plan isn't blown up into a blur of pixels.
    return toCss(box, { ...best, scale: Math.min(best.scale, 3) });
  }
  const { points } = unit.shape;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const box = { x: Math.min(...xs), y: Math.min(...ys) };
  box.w = Math.max(...xs) - box.x;
  box.h = Math.max(...ys) - box.y;

  const free = isNarrow
    ? { left: 8, right: W - 92, top: 64, bottom: H * 0.44 - 8 }
    : { left: 404, right: W - 136, top: 72, bottom: H - 72 };
  const unitFit = fit(box, free, W, H, PLAN, 0.82);
  return toCss(box, { ...unitFit, scale: Math.min(Math.max(unitFit.scale, 1), 4) });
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
          <g className="plan-pin__pop">
            <circle className="plan-pin__halo" r="22" />
            <circle className="plan-pin__dot" r="13" />
            <rect className="plan-pin__tag" x={-tagW / 2} y="22" width={tagW} height="24" rx="6" />
            <text className="plan-pin__text" y="39">{unit.code}</text>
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
// `floor` is the active one: the base follows the same camera as its plan.
export function PlanBase({ floor, selectedUnit, isNarrow }) {
  const { plan: PLAN, demo } = useBuilding();
  const { w, h } = useViewport();
  return (
    <svg
      className="plan-base"
      viewBox={`0 0 ${PLAN.width} ${PLAN.height}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <g className="plan-camera" style={{ transform: cameraFor(selectedUnit, isNarrow, PLAN, w, h, floor) }}>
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
// montarse ('up' | 'down'), o null si se llegó desde la fachada.
export default function FloorPlan({ floor, pos, from, selectedUnit, isNarrow, onSelect, onGone }) {
  const { plan: PLAN } = useBuilding();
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
      <g className="plan-camera" style={{ transform: cameraFor(exiting ? null : selectedUnit, isNarrow, PLAN, w, h, floor) }}>
        {/* Con contorno la sombra lo sigue (cae dentro de los patios); sin él, la
            caja de todo el edificio, como siempre. */}
        <SlabShape floor={floor.shape ? floor : null} plan={PLAN} className="plan-shadow" dx={10} dy={16} />
        <PlanArt floor={floor} selectedUnit={selectedUnit} onSelect={onSelect} />
      </g>
    </svg>
  );
}
