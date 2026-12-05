// Connects street axes on the satellite plan and tests surface clicks.
// The outline and union are shared with the visor's 3D map.
export { buildStreetRibbon, unionStreetAreas } from '@map3d/streetRibbon.js';

// At a street endpoint the axis extends. At an interior vertex it branches,
// and the two outlines are joined when drawn.
export function findAxisEndpointSnap(point, calleShapes, threshold) {
  let best = null;
  let bestDist = threshold;
  for (const shape of calleShapes) {
    if (!shape.axis || shape.axis.length < 2) continue;
    shape.axis.forEach((pt, i) => {
      const end = i === 0 ? 'start' : i === shape.axis.length - 1 ? 'end' : 'interior';
      const d = Math.hypot(pt[0] - point[0], pt[1] - point[1]);
      if (d < bestDist) {
        bestDist = d;
        best = { shapeId: shape.id, end, vertexIndex: i, point: pt };
      }
    });
  }
  return best;
}

// `newPoints[0]` es el click que generó el snap (cerca de `existingAxis` en
// el extremo `end`, pero no exactamente encima) — se descarta y se usa el
// punto exacto del eje existente para no dejar un micro-segmento en la unión.
export function mergeStreetAxis(existingAxis, end, newPoints) {
  const rest = newPoints.slice(1);
  if (end === 'end') return [...existingAxis, ...rest];
  return [...rest.slice().reverse(), ...existingAxis];
}

export function pointInPolygon([px, py], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects = (yi > py) !== (yj > py) &&
      px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}
