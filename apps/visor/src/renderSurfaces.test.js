import { describe, it, expect } from 'vitest';
import { prepareRenderSurfaces, SURFACE_COLORS } from './renderSurfaces.js';

const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

describe('prepareRenderSurfaces', () => {
  it('sin datos no hay superficies', () => {
    expect(prepareRenderSurfaces(null)).toEqual([]);
  });

  it('manzanas antes que calles en los dos formatos de dibujo', () => {
    const surfaces = prepareRenderSurfaces({
      manzanas: [{ id: 1, points: rect(0, 0, 10, 10) }],
      calles: [{ id: 2, points: rect(20, 0, 10, 10) }],
      manzanaOpacity: 0.5,
    });
    const ids = ['render-manzana-1', 'render-calle-2'];
    expect(surfaces.map((surface) => surface.id)).toEqual(ids);
    expect(surfaces[0]).toMatchObject({ color: SURFACE_COLORS.light.manzana, opacity: 0.5 });
  });

  it('respeta las capas ocultas y el modo oscuro', () => {
    const surfaces = prepareRenderSurfaces({
      manzanas: [{ id: 1, points: rect(0, 0, 10, 10) }],
      calles: [{ id: 2, points: rect(20, 0, 10, 10) }],
      layersVisible: { manzanas: false, calles: true },
      colorMode: 'dark',
    });
    expect(surfaces.map((surface) => surface.id)).toEqual(['render-calle-2']);
    expect(surfaces[0].color).toBe(SURFACE_COLORS.dark.calle);
  });

  it('las calles "Ruta" que se tocan se unen en un solo contorno', () => {
    const surfaces = prepareRenderSurfaces({
      calles: [
        { id: 'a', axis: true, points: rect(0, 0, 100, 10) },
        { id: 'b', axis: true, points: rect(50, 0, 10, 100) },
      ],
    });
    expect(surfaces).toHaveLength(1);
    expect(surfaces[0]).toMatchObject({ id: 'render-calle-union-0', stroke: '#a68a5b', strokeWidth: 2 });
  });
});
