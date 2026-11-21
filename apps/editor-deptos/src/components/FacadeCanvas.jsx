// Canvas of the facade photo: one contour per floor (`facade_outline`, in pixels of
// the photo). The visor uses them for the floor hover and to size each floor plan,
// so they are drawn here stacked over the real image.
import { useEffect, useRef, useState } from 'react';
import { dotGrid, fitView, pointerIn, useWheelZoom } from '../canvasView.js';
import { centroid, pointsAttr, round } from '../geometry.js';
import { isTypingOrModal } from '../keyboard.js';
import { useLatest } from '../useLatest.js';
import Icon from './icons.jsx';

const HANDLE_PX = 6;
const CLOSE_PX = 12;
// Radio en pantalla dentro del cual un punto se pega a un vértice de otro piso: así la
// losa de un piso y el techo del de abajo comparten puntos y no queda una ranura.
const SNAP_PX = 10;

const outlineOf = (f) => (f.facade_outline?.length >= 3 ? f.facade_outline : null);

/** Sin contorno en el piso elegido se dibuja con clics; con contorno se editan sus puntos.
    Clic en el contorno de otro piso lo elige. */
export default function FacadeCanvas({ photo, floors, floor, onSelectFloor, onOutline }) {
  const svgRef = useRef(null);
  const wrapRef = useRef(null);
  const dragRef = useRef(null);
  const spaceRef = useRef(false);
  const W = photo.width || 1600;
  const H = photo.height || 900;
  const outline = outlineOf(floor);
  const drawingMode = Boolean(photo.url) && !outline;

  const [size, setSize] = useState({ w: 1, h: 1 });
  const [view, setView] = useState(() => fitView(W, H));
  const [draft, setDraft] = useState(null); // puntos del piso elegido mientras se arrastra
  const [drawing, setDrawing] = useState([]);
  const [cursor, setCursor] = useState(null);

  // Cambiar de piso descarta el dibujo a medias (el encuadre se mantiene: es la misma foto).
  const [shownFloor, setShownFloor] = useState(floor.id);
  if (floor.id !== shownFloor) {
    setShownFloor(floor.id);
    setDrawing([]);
  }
  // Foto nueva de otro tamaño: re-encuadrar.
  const [shownSize, setShownSize] = useState(`${W}x${H}`);
  if (`${W}x${H}` !== shownSize) {
    setShownSize(`${W}x${H}`);
    setView(fitView(W, H));
  }

  const px = Math.max(view.w / size.w, view.h / size.h); // unidades de foto por píxel de pantalla

  useEffect(() => {
    const el = svgRef.current;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth || 1, h: el.clientHeight || 1 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useWheelZoom(svgRef, setView);

  // Vértices de los otros pisos, candidatos para pegarse.
  const others = floors.filter((f) => f.id !== floor.id && outlineOf(f));
  const snapTargets = others.flatMap(outlineOf);

  const snap = (p) => {
    let best = null;
    let bestD = SNAP_PX * px;
    for (const q of snapTargets) {
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (d <= bestD) [best, bestD] = [q, d];
    }
    return best ? [...best] : p;
  };

  const toPhoto = (e) => {
    const p = pointerIn(svgRef.current, e);
    return [round(p.x), round(p.y)];
  };

  const closeDrawing = (points) => {
    if (points.length >= 3) onOutline(floor.id, points);
    setDrawing([]);
  };

  const onKeyDown = useLatest((e) => {
    if (isTypingOrModal()) return;
    if (e.code === 'Space') spaceRef.current = true;
    if (!drawingMode) return;
    if (e.key === 'Escape') setDrawing([]);
    else if (e.key === 'Backspace') setDrawing((d) => d.slice(0, -1));
    else if (e.key === 'Enter') closeDrawing(drawing);
  });

  useEffect(() => {
    const down = (e) => onKeyDown.current(e);
    const up = (e) => {
      if (e.code === 'Space') spaceRef.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [onKeyDown]);

  const startPan = (e) => {
    dragRef.current = { type: 'pan', startClient: { x: e.clientX, y: e.clientY }, view };
    svgRef.current.setPointerCapture(e.pointerId);
  };

  const onPointerDown = (e) => {
    // Botón del medio o derecho, o Espacio + izquierdo, arrastran la vista (como en la planta).
    const panButton = e.button === 1 || e.button === 2 || (e.button === 0 && spaceRef.current);
    if (panButton || (e.button === 0 && !drawingMode)) {
      if (panButton) e.preventDefault();
      startPan(e);
    }
  };

  const onPointerMove = (e) => {
    const drag = dragRef.current;
    if (drawingMode) setCursor(snap(toPhoto(e)));
    if (!drag) return;
    if (drag.type === 'pan') {
      const k = Math.max(drag.view.w / size.w, drag.view.h / size.h);
      setView({
        ...drag.view,
        x: drag.view.x - (e.clientX - drag.startClient.x) * k,
        y: drag.view.y - (e.clientY - drag.startClient.y) * k,
      });
    } else if (drag.type === 'vertex') {
      const p = snap(toPhoto(e));
      // También en el ref: el pointerup puede llegar antes de que se renderice este draft.
      drag.draft = drag.points.map((q, i) => (i === drag.index ? p : q));
      setDraft(drag.draft);
    }
  };

  const endDrag = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.draft) onOutline(floor.id, drag.draft);
    setDraft(null);
  };

  const onCanvasClick = (e) => {
    if (!drawingMode || e.button !== 0 || spaceRef.current) return;
    const p = snap(toPhoto(e));
    if (drawing.length >= 3) {
      const [fx, fy] = drawing[0];
      if (Math.hypot(p[0] - fx, p[1] - fy) <= CLOSE_PX * px) {
        closeDrawing(drawing);
        return;
      }
    }
    setDrawing((d) => [...d, p]);
  };

  const editPoints = draft || outline;

  const startVertexDrag = (e, index) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (e.altKey && editPoints.length > 3) {
      onOutline(floor.id, editPoints.filter((_, i) => i !== index));
      return;
    }
    dragRef.current = { type: 'vertex', index, points: editPoints };
    svgRef.current.setPointerCapture(e.pointerId);
  };

  const insertVertex = (e, edgeIndex) => {
    e.stopPropagation();
    const next = [...editPoints];
    next.splice(edgeIndex + 1, 0, toPhoto(e));
    onOutline(floor.id, next);
  };

  // Clic en otro piso lo elige; mientras se dibuja, los clics son puntos del dibujo.
  const onOtherDown = (e, f) => {
    if (drawingMode && drawing.length > 0) return;
    if (e.button !== 0 || spaceRef.current) return;
    e.stopPropagation();
    onSelectFloor(f.id);
  };

  const trackGlow = (e) => {
    const el = wrapRef.current;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--glow-x', `${e.clientX - r.left}px`);
    el.style.setProperty('--glow-y', `${e.clientY - r.top}px`);
  };

  return (
    <div ref={wrapRef} className="canvas-wrap" style={dotGrid(view, size, px)} onPointerMove={trackGlow}>
      <svg
        ref={svgRef}
        className="canvas"
        style={{ cursor: drawingMode ? 'crosshair' : 'default' }}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={onCanvasClick}
        onDoubleClick={(e) => drawingMode && e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <rect x="0" y="0" width={W} height={H} className="canvas-frame" />
        {photo.url ? (
          <image href={photo.url} x="0" y="0" width={W} height={H} preserveAspectRatio="none" />
        ) : (
          <text x={W / 2} y={H / 2} className="canvas-hint" textAnchor="middle" fontSize={Math.max(W, H) / 30}>
            Subí la foto de la fachada
          </text>
        )}

        {/* Los otros pisos: relleno tenue y su código, para ver qué falta y elegirlos. */}
        {others.map((f) => {
          const pts = outlineOf(f);
          const [cx, cy] = centroid(pts);
          return (
            <g key={f.id}>
              <polygon
                points={pointsAttr(pts)}
                className="facade-floor"
                strokeWidth={1.5 * px}
                style={{ cursor: drawing.length ? undefined : 'pointer' }}
                onPointerDown={(e) => onOtherDown(e, f)}
              />
              <text x={cx} y={cy} className="unit-label" fontSize={13 * px} textAnchor="middle" dominantBaseline="central">
                {f.code}
              </text>
            </g>
          );
        })}

        {editPoints && (
          <g>
            <polygon points={pointsAttr(editPoints)} className="facade-floor is-selected" strokeWidth={2 * px} pointerEvents="none" />
            <text
              x={centroid(editPoints)[0]}
              y={centroid(editPoints)[1]}
              className="unit-label"
              fontSize={15 * px}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {floor.code}
            </text>
            {editPoints.map((p, i) => {
              const q = editPoints[(i + 1) % editPoints.length];
              return (
                <line
                  key={`e${i}`}
                  x1={p[0]}
                  y1={p[1]}
                  x2={q[0]}
                  y2={q[1]}
                  stroke="transparent"
                  strokeWidth={10 * px}
                  onPointerDown={(e) => e.button === 0 && e.stopPropagation()}
                  onDoubleClick={(e) => insertVertex(e, i)}
                />
              );
            })}
            {editPoints.map((p, i) => (
              <circle
                key={`v${i}`}
                cx={p[0]}
                cy={p[1]}
                r={HANDLE_PX * px}
                className="handle"
                strokeWidth={1.5 * px}
                onPointerDown={(e) => startVertexDrag(e, i)}
              />
            ))}
          </g>
        )}

        {drawingMode && drawing.length > 0 && (
          <g pointerEvents="none">
            <polyline
              points={pointsAttr(cursor ? [...drawing, cursor] : drawing)}
              fill="none"
              stroke="#facc15"
              strokeWidth={2 * px}
              strokeDasharray={`${6 * px} ${4 * px}`}
            />
            {drawing.map((p, i) => (
              <circle key={i} cx={p[0]} cy={p[1]} r={(i === 0 ? HANDLE_PX + 2 : HANDLE_PX - 2) * px} fill={i === 0 ? '#facc15' : '#fff'} />
            ))}
          </g>
        )}
      </svg>

      {photo.url && (
        <div className="canvas-mode" role="status">
          <Icon name="outline" size={16} />
          <span>
            {outline ? 'Editando' : 'Dibujando'} el contorno de <strong>{floor.name || `Piso ${floor.code}`}</strong> en la fachada
          </span>
        </div>
      )}
      <div className="canvas-tools">
        <button className="icon-btn" title="Encuadrar la fachada" aria-label="Encuadrar la fachada" onClick={() => setView(fitView(W, H))}>
          <Icon name="fit" />
        </button>
      </div>
      <div className="canvas-help is-open">
        <ul>
          {(drawingMode ? HELP.draw : HELP.edit).map(([keys, what]) => (
            <li key={what}>
              {keys.map((k) => (
                <kbd key={k}>{k}</kbd>
              ))}
              {what}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const HELP = {
  draw: [
    [['Clic'], 'agregar punto (se pega a los pisos vecinos)'],
    [['Enter'], 'cerrar (o clic en el primero)'],
    [['⌫'], 'deshacer punto'],
    [['Esc'], 'descartar'],
  ],
  edit: [
    [['Arrastrar'], 'mover punto'],
    [['Doble clic'], 'agregar punto en un borde'],
    [['Alt', 'clic'], 'borrar punto'],
    [['Clic'], 'en otro piso para elegirlo'],
  ],
};
