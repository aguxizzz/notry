// Projects the satellite view's filled polygons into panorama texture pixels.
// The editor previews the outlines and exports streets and blocks for the public viewer.
import earcut from 'earcut';
import { geoHomography } from './geoCalibration.js';
import { displayRings, surfaceRings } from './geoSurfaces.js';
import { invertHomography } from './homography.js';
import { isProjectorValid } from './panoramaProjection.js';
import { projectPolygonDense } from './projection.js';

function calibratedRings(geoSurfaces, geoPoints, projector, lotRings) {
  if (!geoSurfaces || !isProjectorValid(projector)) return [];
  const H = geoHomography(geoPoints);
  const Hinv = H && invertHomography(H);
  if (!Hinv) return [];

  // Union streets on the ground: texture coordinates wrap at the seam.
  return displayRings(surfaceRings(geoSurfaces, H, Hinv, lotRings));
}

/**
 * Returns { kind, id, ring, holes, color? } in texture pixels, or [] until both
 * calibrations are available. lotRings are blueprint outlines used to cut green
 * and water surfaces, just as in the satellite view.
 */
export function panoramaSurfaces(geoSurfaces, geoPoints, projector, lotRings = []) {
  return calibratedRings(geoSurfaces, geoPoints, projector, lotRings).flatMap(surface => {
    // A calibrated 360° ray projector also sees the ground behind the initial
    // camera direction. Keep these rays and let the viewer clip to its view.
    const ring = projectPolygonDense(surface.ring, projector);
    const holes = surface.holes.map(hole => projectPolygonDense(hole, projector));
    // Skip invalid pieces instead of accidentally filling a hole.
    if (!ring || holes.some(hole => !hole)) return [];
    return [{ ...surface, ring, holes }];
  });
}

function viewerRings({ ring, holes }) {
  if (!holes.length) return [ring];

  // The viewer reads simple polygons. Triangulate in plan coordinates so
  // closed street loops keep their empty interior even across the pano seam.
  const vertices = [...ring];
  const holeStarts = holes.map(hole => {
    const start = vertices.length;
    vertices.push(...hole);
    return start;
  });
  const indices = earcut(vertices.flat(), holeStarts);
  const triangles = [];
  for (let i = 0; i < indices.length; i += 3) {
    triangles.push(indices.slice(i, i + 3).map(index => vertices[index]));
  }
  return triangles;
}

/** Returns the existing viewer geometry format for the two supported layers. */
export function projectRenderGeometry(geoSurfaces, geoPoints, projector) {
  const manzanas = [];
  const calles = [];
  const rings = calibratedRings({
    manzanas: geoSurfaces?.manzanas,
    calles: geoSurfaces?.calles,
  }, geoPoints, projector);
  for (const surface of rings) {
    const target = surface.kind === 'calle' ? calles : manzanas;
    const pieces = viewerRings(surface);
    const polygons = pieces.map(ring => projectPolygonDense(ring, projector));
    // A partly failed street loop would show gaps or leave a stray fill.
    if (polygons.some(points => !points)) continue;
    polygons.forEach((points, i) => {
      const id = pieces.length === 1 ? surface.id : `${surface.id}-${i}`;
      target.push({ id, points });
    });
  }
  return { manzanas, calles };
}
