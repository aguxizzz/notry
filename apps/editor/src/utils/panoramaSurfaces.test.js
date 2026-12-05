// Exercises satellite-to-panorama projection against a known camera and
// a geographic calibration with different scales on the two blueprint axes.
import { describe, expect, it } from 'vitest';
import { PANO, syntheticCorrespondences, trueTexture } from '../test/syntheticCamera.js';
import { computeProjector } from './panoramaProjection.js';
import { pointInPolygon } from './streetPath.js';
import { panoramaSurfaces, projectRenderGeometry } from './panoramaSurfaces.js';

const projector = computeProjector(syntheticCorrespondences(), PANO);
const geoPoints = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => ({
  blueprint: [x, y],
  geo: [0.002 * (1 - y), 0.004 * x],
}));
const box = (left, top, right, bottom) => [[left, top], [right, top], [right, bottom], [left, bottom]];
const manzana = { id: 'block', points: box(0.2, 0.2, 0.6, 0.4) };

// Ring start and winding can change when the satellite view cuts or joins shapes.
const hasProjectedPoint = (ring, point) => {
  const [x, y] = trueTexture(point);
  return ring.some(([px, py]) => Math.hypot(x - px, y - py) < 0.01);
};

describe('panoramaSurfaces', () => {
  it('densifies a block through the same ground camera as the lots', () => {
    const [block] = panoramaSurfaces({ manzanas: [manzana] }, geoPoints, projector);
    expect(block).toMatchObject({ kind: 'manzana', id: 'block', holes: [] });
    expect(block.ring.length).toBeGreaterThan(manzana.points.length);
    expect(manzana.points.every(point => hasProjectedPoint(block.ring, point))).toBe(true);
  });

  it('projects both edges of a street at its geographic width', () => {
    const calle = { id: 'street', axis: [[0.2, 0.5], [0.8, 0.5]], width: 12 };
    const [street] = panoramaSurfaces({ calles: [calle] }, geoPoints, projector);
    // A horizontal axis extends 6 meters in latitude on each side.
    const halfWidth = 6 / (0.002 * 111320);
    expect(street.kind).toBe('calle');
    expect(hasProjectedPoint(street.ring, [0.2, 0.5 - halfWidth])).toBe(true);
    expect(hasProjectedPoint(street.ring, [0.2, 0.5 + halfWidth])).toBe(true);
  });

  it('projects a lot cutout as a hole in a green surface', () => {
    const lot = box(0.3, 0.3, 0.4, 0.4);
    const [green] = panoramaSurfaces(
      { verdes: [{ id: 'green', points: box(0.1, 0.1, 0.8, 0.8) }] },
      geoPoints, projector, [lot],
    );
    expect(green).toMatchObject({ kind: 'verde', id: 'green' });
    expect(green.holes).toHaveLength(1);
    expect(lot.every(point => hasProjectedPoint(green.holes[0], point))).toBe(true);
  });

  it('keeps a surface outside the blueprint that wraps around the panorama seam', () => {
    // The ground at ny < -0.3 is behind the initial view of the synthetic camera.
    const points = box(0.4, -0.8, 0.6, -0.5);
    const [block] = panoramaSurfaces({ manzanas: [{ ...manzana, points }] }, geoPoints, projector);
    expect(points.every(point => hasProjectedPoint(block.ring, point))).toBe(true);
    expect(block.ring.some(([x]) => x < 200)).toBe(true);
    expect(block.ring.some(([x]) => x > PANO.width - 200)).toBe(true);
  });

  it('returns no polygons while either calibration is missing', () => {
    const surfaces = { manzanas: [manzana] };
    expect(panoramaSurfaces(surfaces, geoPoints, null)).toEqual([]);
    expect(panoramaSurfaces(surfaces, geoPoints.slice(0, 3), projector)).toEqual([]);
    expect(panoramaSurfaces(null, geoPoints, projector)).toEqual([]);
  });
});

describe('projectRenderGeometry', () => {
  it('exports blocks and the joined street network in the viewer format', () => {
    const corners = box(0.2, 0.2, 0.8, 0.8);
    const calles = corners.map((point, i) => ({
      id: `street-${i}`, axis: [point, corners[(i + 1) % corners.length]], width: 12,
    }));
    const surfaces = {
      calles,
      manzanas: [manzana],
      verdes: [{ id: 'green', points: corners }],
    };
    const [loop] = panoramaSurfaces(surfaces, geoPoints, projector);
    // A closed network has a hole that the viewer's simple polygons must preserve.
    expect(loop.holes).toHaveLength(1);
    const exported = projectRenderGeometry(surfaces, geoPoints, projector);
    expect(exported.manzanas).toEqual([{ id: 'block', points: expect.any(Array) }]);
    expect(new Set(exported.calles.map(({ id }) => id)).size).toBe(exported.calles.length);
    const filled = point => exported.calles.some(({ points }) => pointInPolygon(trueTexture(point), points));
    expect(filled([0.5, 0.2])).toBe(true);
    expect(filled([0.5, 0.5])).toBe(false);
  });
});
