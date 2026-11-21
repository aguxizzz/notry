// View helpers shared by the two canvases (floor plan and facade photo): framing,
// wheel zoom, the world-anchored dot grid and pointer → SVG coordinates.
import { useEffect } from 'react';

const DOT_PX = 22; // separación aproximada de la grilla de puntos en pantalla

// Grilla de puntos anclada al mundo: se desplaza con el paneo y, al hacer zoom, salta de
// a potencias de 2 para que la separación en pantalla quede entre DOT_PX/√2 y DOT_PX·√2.
// Es solo background-position/size del contenedor: no agrega nodos al SVG.
export function dotGrid(view, size, px) {
  const step = 2 ** Math.round(Math.log2(DOT_PX * px)) / px;
  // Dónde cae el origen del mundo en pantalla (viewBox con xMidYMid meet: centrado).
  const ox = (size.w - view.w / px) / 2 - view.x / px;
  const oy = (size.h - view.h / px) / 2 - view.y / px;
  return { '--dot-step': `${step}px`, '--dot-x': `${ox % step}px`, '--dot-y': `${oy % step}px` };
}

// Posición del puntero en el sistema de coordenadas de `el` (el <svg> = mundo, un <g>
// transformado = sus coordenadas locales).
export function pointerIn(el, e) {
  return new DOMPoint(e.clientX, e.clientY).matrixTransform(el.getScreenCTM().inverse());
}

// Encuadre que muestra W × H entero con un margen alrededor.
export function fitView(W, H) {
  const margin = Math.max(W, H) * 0.08;
  return { x: -margin, y: -margin, w: W + margin * 2, h: H + margin * 2 };
}

// Zoom con la rueda, anclado al cursor. Listener no pasivo para poder frenar el scroll
// de la página, por eso no va como onWheel de React.
export function useWheelZoom(svgRef, setView) {
  useEffect(() => {
    const svg = svgRef.current;
    const onWheel = (e) => {
      e.preventDefault();
      const w = pointerIn(svg, e);
      const f = e.deltaY > 0 ? 1.12 : 1 / 1.12;
      setView((v) => ({ x: w.x - (w.x - v.x) * f, y: w.y - (w.y - v.y) * f, w: v.w * f, h: v.h * f }));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [svgRef, setView]);
}
