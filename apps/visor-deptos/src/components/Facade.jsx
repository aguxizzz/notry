import { useLayoutEffect, useRef, useState } from 'react';
import { useBuilding } from '../building.js';

// La fachada es una maqueta 3D en CSS (sin WebGL): cada piso es un frente (su
// franja de la foto) más, en la maqueta sólida, sus paredes. Entrar a un piso
// es un zoom recto de la cámara hacia ese piso mientras la planta 2D aparece
// encima en fundido; los tiempos y las curvas están en index.css (STAGE).

// Distancia de la cámara, relativa al lado mayor de la pantalla.
const PERSPECTIVE = 2;

// En coordenadas del viewBox de fachada por defecto (1600×900, suelo en 860).
const NEIGHBOURS = [
  { x: 0, y: 700, w: 250, h: 160 },
  { x: 250, y: 740, w: 190, h: 120 },
  { x: 440, y: 690, w: 220, h: 170 },
  { x: 940, y: 730, w: 210, h: 130 },
  { x: 1150, y: 760, w: 170, h: 100 },
  { x: 1320, y: 700, w: 280, h: 160 },
];

function useViewport() {
  const [size, setSize] = useState(() => ({
    w: window.innerWidth,
    h: window.innerHeight,
  }));
  useLayoutEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return size;
}

// Entering a floor zooms ZOOM× into it, and the floor moves ZOOM_CENTER of the
// way to the middle of the screen (0 = zoom in place, 1 = all the way: a big
// pan reads as travelling rather than leaning in). Picked in a lab against a
// zoom that filled the screen with the floor, which looked cartoonish.
const ZOOM = 1.6;
const ZOOM_CENTER = 0.5;

// Transform of the camera (`.bld-rig`), the only thing that moves; CSS animates
// between the two poses.
//   fachada: de frente, encuadre "slice" con el suelo abajo.
//   piso:    the same view zoomed into the chosen floor. Barely seen: the 2D
//            plan fades in over it while it's still moving.
function cameraFor({ facade: FACADE, floorById, depth }, view, floorId, vw, vh) {
  const { scale: fs, groundY } = facadeFrame(FACADE, floorById, vw, vh);
  // The world is pushed back by depth/2 so the facade plane sits at z = 0: it's
  // drawn 1:1 like the photo and the 2D zoom scales it exactly. With the fronts
  // at +depth/2 the perspective magnified them (×1.3 on Citrino's deep plan)
  // and the bottom and top floors fell off the screen.
  const pushBack = `translateZ(${-depth / 2}px)`;
  if (view !== 'floor') return `translate3d(${vw / 2}px, ${groundY}px, 0) scale(${fs}) ${pushBack}`;

  // Center of the floor's front in the world (origin at the base of the tower)
  // and where the facade pose puts it on screen.
  const floor = floorById[floorId];
  const cx = floor.front.x + floor.front.w / 2 - (FACADE.x + FACADE.w / 2);
  const cy = floor.y - FACADE.ground + floor.h / 2;
  const px = vw / 2 + fs * cx;
  const py = groundY + fs * cy;
  const s = fs * ZOOM;
  const tx = px + (vw / 2 - px) * ZOOM_CENTER;
  const ty = py + (vh / 2 - py) * ZOOM_CENTER;
  // Same list of functions as the facade pose, so the transition interpolates
  // each one and the floor's center travels in a straight line.
  return `translate3d(${tx - s * cx}px, ${ty - s * cy}px, 0) scale(${s}) ${pushBack}`;
}

// Framing of the facade view: the photo fills the screen ("slice", ground at the
// bottom), but the whole tower has to fit with a margin above it. On screens
// wider than the photo the excess height used to be cut from the top, i.e. from
// the roof; now the photo first slides down (cutting the street instead) and only
// if that's not enough it shrinks, which can leave the sky showing at the sides.
function facadeFrame(FACADE, floorById, vw, vh) {
  const towerTop = Math.min(...Object.values(floorById).map((f) => f.y));
  const span = FACADE.ground - towerTop;
  const margin = Math.min(24, vh * 0.03);
  const scale = Math.min(Math.max(vw / FACADE.width, vh / FACADE.height), (vh - 2 * margin) / span);
  let groundY = vh - (FACADE.height - FACADE.ground) * scale;
  // Roof above the margin: move everything down until it fits (the ground can't
  // go below vh - margin thanks to the cap on `scale`). But never past the photo's
  // own top edge (ground · scale), or a strip of plain sky would show above it:
  // with little sky in the photo the margin just ends up smaller.
  groundY = Math.max(groundY, Math.min(margin + span * scale, FACADE.ground * scale));
  return { scale, groundY };
}

// Highlight of a floor on hover. With a facade outline it follows that outline
// (in the front's own coordinates); without one, it's the whole band.
function FrontHit({ floor }) {
  const { front, outline, y, h } = floor;
  if (outline) {
    const points = outline.map(([px, py]) => `${px - front.x},${py - y}`).join(' ');
    return <polygon className="facade-floor__hit" points={points} />;
  }
  return <rect className="facade-floor__hit" x={-6} y={0} width={front.w + 12} height={h} />;
}

function FrontArt({ floor, w, facade }) {
  const { h, kind } = floor;

  // With a facade photo, each front is just its band of the image: the whole
  // image is shifted so the floor's rectangle lands on this floor's viewBox.
  // The nested <svg> clips it to that band, since the outer one has overflow
  // visible (for the hover outline) and would otherwise paint the full photo.
  // It bleeds 1 unit down over the floor below (same pixels, so invisible) to
  // hide the hairline seams that subpixel rounding leaves between bands.
  if (facade.image) {
    return (
      <svg width={w} height={h + 1}>
        <image
          href={facade.image}
          x={-floor.front.x}
          y={-floor.y}
          width={facade.width}
          height={facade.height}
          preserveAspectRatio="none"
        />
      </svg>
    );
  }

  if (kind === 'roof') {
    return (
      <>
        <rect className="facade-floor__body" x={14} y={0} width={w - 28} height={h} />
        <rect className="facade-floor__slab" x={14} y={0} width={w - 28} height={5} />
      </>
    );
  }

  const half = (w - 36) / 2;
  return (
    <>
      <rect className="facade-floor__body" x={0} y={0} width={w} height={h} />
      {kind === 'ground' ? (
        <>
          <rect className="facade-floor__glass" x={14} y={16} width={150} height={h - 16} />
          <rect className="facade-floor__glass" x={190} y={26} width={64} height={h - 26} />
        </>
      ) : (
        <>
          <rect className="facade-floor__glass" x={12} y={14} width={half} height={h - 22} />
          <rect className="facade-floor__glass" x={24 + half} y={14} width={half} height={h - 22} />
          <rect className="facade-floor__rail" x={6} y={h - 22} width={w - 12} height={14} />
        </>
      )}
      <rect className="facade-floor__slab" x={-6} y={h - 8} width={w + 12} height={8} />
    </>
  );
}

// Light for the solid model's walls, as an (x, z) direction: mostly from the
// front, a bit from the left, so each side of the outline gets its own tone.
const LIGHT = [-0.45, 0.89];

// Walls of one floor for the solid model: one per side of its outline (or of
// its footprint box), in world units, so the tower reads as a mass and not as
// a sheet of paper. Sides on the facade line are skipped, since the photo
// front already covers them; walls facing away are culled by the browser
// (backface-visibility), so there's no need to filter them here.
function wallsOf(floor, PLAN, depth) {
  const { s, spanX, baseX } = floor.place;
  // The mock demo has no footprint per floor: there the whole plan is the box.
  const f = floor.footprint || PLAN;
  let pts = floor.shape || [
    [f.x, f.y],
    [f.x + f.w, f.y],
    [f.x + f.w, f.y + f.h],
    [f.x, f.y + f.h],
  ];
  // A wall's visible face points to the left of its side's direction (in x, z
  // with z towards the viewer), which is outward only for a negative area.
  let area = 0;
  pts.forEach(([x0, z0], i) => {
    const [x1, z1] = pts[(i + 1) % pts.length];
    area += x0 * z1 - x1 * z0;
  });
  if (area > 0) pts = [...pts].reverse();

  // Plan y maps to world z: the plan's bottom edge is the facade line.
  const front = PLAN.y + PLAN.h;
  const walls = [];
  pts.forEach(([x0, z0], i) => {
    const [x1, z1] = pts[(i + 1) % pts.length];
    if (front - z0 < 2 && front - z1 < 2) return;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 1) return;
    const light = Math.max(0, (-dz / len) * LIGHT[0] + (dx / len) * LIGHT[1]);
    walls.push({
      key: i,
      width: len * s,
      // rotateY(-angle) turns the wall from +x onto its side's direction.
      transform: `translate3d(${(x0 - spanX) * s + baseX}px, 0, ${depth / 2 - (front - z0) * s}px) rotateY(${-Math.atan2(dz, dx)}rad)`,
      lightness: `${Math.round(66 + light * 22)}%`,
    });
  });
  return walls;
}

// clip-path for the backdrop photo: the whole image minus each floor's band
// (evenodd turns every inner ring into a hole; bands only touch, never overlap).
// Holes are 1 unit narrower per side so no seam shows between the fronts and
// the backdrop. With facade outlines the bands differ per floor (a podium wider
// than the tower), so it's one ring per floor, not one tower rectangle.
function photoHole(facade, floors) {
  const { width: W, height: H } = facade;
  const rings = floors.map(({ front, y, h }) => {
    const x1 = front.x + 1;
    const x2 = front.x + front.w - 1;
    return `${x1}px ${y}px, ${x1}px ${y + h}px, ${x2}px ${y + h}px, ${x2}px ${y}px, ${x1}px ${y}px`;
  });
  // After each ring the path goes back to 0 0, so the outer rectangle stays closed.
  return `polygon(evenodd, 0 0, ${W}px 0, ${W}px ${H}px, 0 ${H}px, 0 0, ${rings.join(', 0 0, ')}, 0 0)`;
}

// The plan image of the floor under the mouse starts downloading right away, so
// it's there when the 2D plan fades in (that's only ~0.2s after the click).
function preloadPlan(floor) {
  if (floor?.image) new Image().src = floor.image.href;
}

export default function Facade({ view, floorId, hoverId, onHover, onEnter }) {
  const building = useBuilding();
  // `depth`: fondo del edificio, el de la planta más profunda una vez escalada a la
  // fachada (sale de placeFloors en building.js).
  const { facade: FACADE, plan: PLAN, floors, depth } = building;
  const { w: vw, h: vh } = useViewport();
  const facadeScale = facadeFrame(FACADE, building.floorById, vw, vh).scale;
  const centerX = FACADE.x + FACADE.w / 2;
  // Solid model (walls) is the default; a building can still opt out with
  // facade.solid = false in its JSON (the lab's ?solida=0 does that too).
  const solid = FACADE.solid !== false;

  // Al cambiar el tamaño de la pantalla la cámara salta a la pose nueva, sin
  // animar.
  const ref = useRef(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    const el = ref.current;
    el.classList.add('no-anim');
    const raf = requestAnimationFrame(() => el.classList.remove('no-anim'));
    return () => cancelAnimationFrame(raf);
  }, [vw, vh]);

  return (
    <div
      ref={ref}
      className="bld"
      style={{
        perspective: `${Math.round(Math.max(vw, vh) * PERSPECTIVE)}px`,
        '--depth': `${depth}px`,
        '--sky-w': `${Math.ceil((vw / facadeScale) * 1.5)}px`,
        '--sky-h': `${Math.ceil((vh / facadeScale) * 1.5)}px`,
      }}
    >
      <div
        className="bld-rig"
        style={{ transform: cameraFor(building, view, floorId, vw, vh) }}
        role="group"
        aria-label="Fachada del edificio"
      >
        <div className="bld-sky" />
        {FACADE.backdrop ? (
          // The photo already has the street and neighbours, so it
          // replaces the drawn ones. It sits right behind the fronts with the
          // tower cut out, so only the fronts draw the tower (in perspective
          // the two copies didn't line up exactly at the edges).
          <div
            className="bld-photo"
            style={{
              left: -centerX,
              top: -FACADE.ground,
              width: FACADE.width,
              height: FACADE.height,
              backgroundImage: `url(${FACADE.backdrop})`,
              clipPath: photoHole(FACADE, floors),
            }}
          />
        ) : (
          <>
            <div className="bld-hood">
              {NEIGHBOURS.map((n) => (
                <i
                  key={n.x}
                  style={{
                    left: n.x - centerX,
                    top: n.y - FACADE.ground,
                    width: n.w,
                    height: n.h,
                  }}
                />
              ))}
            </div>
            <div className="bld-ground bld-ground--back" />
            <div className="bld-ground" />
          </>
        )}

        {floors.map((floor) => (
          <div
            key={floor.id}
            className={`bld-floor${hoverId === floor.id ? ' is-hover' : ''}`}
            style={{
              '--y': `${floor.y - FACADE.ground}px`,
              '--h': `${floor.h}px`,
              '--i': floor.index,
              // Franja de este piso en la fachada, relativa al centro de la torre.
              '--fx': `${floor.front.x - centerX}px`,
              '--fw': `${floor.front.w}px`,
            }}
          >
            {solid &&
              wallsOf(floor, PLAN, depth).map((wall) => (
                <i
                  key={wall.key}
                  className="bld-wall"
                  style={{ width: wall.width, transform: wall.transform, '--l': wall.lightness }}
                />
              ))}
            <button
              type="button"
              className="bld-floor__front"
              data-front={floor.id}
              aria-label={floor.name}
              onMouseEnter={() => {
                onHover(floor.id);
                preloadPlan(floor);
              }}
              onFocus={() => onHover(floor.id)}
              // Salir de un piso y entrar al de al lado cae en el mismo
              // render: el tooltip no se desmonta entre pisos.
              onMouseLeave={() => onHover(null)}
              onBlur={() => onHover(null)}
              onClick={() => onEnter(floor.id)}
            >
              <svg viewBox={`0 0 ${floor.front.w} ${floor.h}`} width={floor.front.w} height={floor.h}>
                <FrontArt floor={floor} w={floor.front.w} facade={FACADE} />
                <FrontHit floor={floor} />
              </svg>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
