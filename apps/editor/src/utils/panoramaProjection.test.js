import { describe, expect, test } from 'vitest';
import { applyProjector, computeProjector, isProjectorValid } from './panoramaProjection.js';
import { PANO, syntheticCorrespondences, trueTexture } from '../test/syntheticCamera.js';
import { rayToSpherical, sphericalToTexture } from './spherical.js';

const projector = computeProjector(syntheticCorrespondences(), PANO);

describe('computeProjector', () => {
  test('con 4 puntos de una cámara real da un proyector válido', () => {
    expect(isProjectorValid(projector)).toBe(true);
    expect(projector.width).toBe(PANO.width);
    expect(projector.height).toBe(PANO.height);
  });

  test('devuelve null sin dimensiones o con menos de 4 pares', () => {
    expect(computeProjector(syntheticCorrespondences(), null)).toBeNull();
    expect(computeProjector(syntheticCorrespondences().slice(0, 3), PANO)).toBeNull();
  });

  test('en una toma de dron hacia abajo los lotes caen del lado de la foto, no en el opuesto', () => {
    // Piso alrededor del nadir, en todas direcciones. El ajuste solo fija H a menos
    // de un factor: sin elegir el signo, la mitad de las calibraciones daban el rayo
    // opuesto y los lotes caían en el cielo, detrás de la cámara.
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let run = 0; run < 50; run++) {
      // The terrain can sit at any heading and off to one side of the nadir.
      const heading = rand() * 2 * Math.PI;
      const [offX, offZ] = [(rand() - 0.5) * 8, (rand() - 0.5) * 8];
      const nadirTexture = ([nx, ny]) => {
        const gx = (nx - 0.5) * 10 + offX;
        const gz = (ny - 0.5) * 10 + offZ;
        const ray = [gx * Math.cos(heading) - gz * Math.sin(heading), -2, gx * Math.sin(heading) + gz * Math.cos(heading)];
        const { yaw, pitch } = rayToSpherical(ray);
        const { textureX, textureY } = sphericalToTexture(yaw, pitch, PANO.width, PANO.height);
        return [textureX, textureY];
      };
      const src = [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]]
        .map(([x, y]) => [x + (rand() - 0.5) * 0.15, y + (rand() - 0.5) * 0.15]);
      const nadirProjector = computeProjector(src.map(s => ({ src: s, dst: nadirTexture(s) })), PANO);
      const [x, y] = applyProjector(nadirProjector, [0.4, 0.6]);
      const [ex, ey] = nadirTexture([0.4, 0.6]);
      expect(Math.hypot(x - ex, y - ey)).toBeLessThan(0.5);
    }
  });

});

describe('applyProjector', () => {
  test.each([
    [[0.5, 0.5]],
    [[0.02, 0.98]],
    [[0.97, 0.03]],
    [[0.3, 0.7]],
  ])('proyecta %j donde cae realmente en el panorama', point => {
    const [x, y] = applyProjector(projector, point);
    const [ex, ey] = trueTexture(point);
    // Error menor a una centésima de pixel sobre una textura de 4000px.
    expect(Math.abs(x - ex)).toBeLessThan(0.01);
    expect(Math.abs(y - ey)).toBeLessThan(0.01);
  });

  test('funciona igual con un panorama recortado (no 2:1)', () => {
    const dims = { width: 4000, height: 1600 };
    const cropped = computeProjector(syntheticCorrespondences(undefined, dims), dims);
    const [x, y] = applyProjector(cropped, [0.4, 0.6]);
    const [ex, ey] = trueTexture([0.4, 0.6], dims);
    expect(x).toBeCloseTo(ex, 2);
    expect(y).toBeCloseTo(ey, 2);
  });
});

describe('plano que no está a escala', () => {
  // Plano ilustrativo: lo dibujado en b está en realidad en distort(b) del terreno,
  // con proporciones algo corridas. Ninguna homografía sola le acierta a todos los puntos.
  const distort = ([nx, ny]) => [nx + 0.04 * Math.sin(3 * ny), ny + 0.05 * nx * nx];
  const realTexture = b => trueTexture(distort(b));
  const pairs = [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9], [0.5, 0.15], [0.85, 0.5], [0.5, 0.85], [0.15, 0.5]];
  const warped = computeProjector(pairs.map(src => ({ src, dst: realTexture(src) })), PANO);
  const errorAt = (p, point) => {
    const [x, y] = applyProjector(p, point);
    const [ex, ey] = realTexture(point);
    return Math.hypot(x - ex, y - ey);
  };

  test('cada punto de calibración cae exacto donde se marcó', () => {
    for (const point of pairs) expect(errorAt(warped, point)).toBeLessThan(0.01);
  });

  test('entre los puntos queda más cerca que el ajuste global solo', () => {
    const globalOnly = { ...warped, warp: null };
    for (const point of [[0.3, 0.3], [0.7, 0.6], [0.4, 0.75]]) {
      expect(errorAt(warped, point)).toBeLessThan(errorAt(globalOnly, point));
    }
  });

  test('con 4 puntos exactos no agrega corrección', () => {
    expect(projector.warp).toBeNull();
  });
});
