// Exercise the panorama layer's actual Three.js buffers without a browser.
// The stage-switcher test covers mounting them in a real WebGL renderer.
import { describe, expect, it, vi } from 'vitest';
import { Color, Vector3 } from 'three';
import { styleLotMarkers } from './annotations.js';
import { createPanoramaLotLayer } from './panoramaLotLayer.js';

function setup() {
  let group;
  const project = vi.fn(({ textureX, textureY }) => ({ yaw: textureX / 100, pitch: textureY / 100 }));
  const viewer = {
    container: { classList: { toggle: vi.fn() } },
    state: { textureData: { panoData: { croppedWidth: 600, fullWidth: 600 } } },
    dataHelper: {
      textureCoordsToSphericalCoords: project,
      sphericalCoordsToVector3: ({ yaw, pitch }) => new Vector3(Math.sin(yaw), pitch, Math.cos(yaw)),
      vector3ToSphericalCoords: (center) => ({ yaw: center.x, pitch: center.y }),
    },
    renderer: {
      addObject: (object) => { group = object; },
      removeObject: vi.fn(),
    },
    needsUpdate: vi.fn(),
  };
  const layer = createPanoramaLotLayer(viewer, { lite: true });
  const makeLot = (id, x) => {
    const polygonPixels = [[x, 0], [x + 4, 0], [x + 4, 4], [x, 4]];
    return [
      { id, polygonPixels, svgStyle: { fill: 'transparent' }, className: 'psv-marker--lot' },
      {
        id: `${id}__border__0`,
        polylinePixels: [...polygonPixels, polygonPixels[0]],
        svgStyle: { stroke: 'rgba(255,255,255,0.9)', strokeWidth: 1.5 },
        className: 'psv-marker--lot',
      },
    ];
  };
  return { layer, group, viewer, project, lots: [...makeLot('a', 0), ...makeLot('b', 10)] };
}

describe('panorama lot paint', () => {
  it('keeps geometry and focus when filters, hover and selection change', () => {
    const { layer, group, project, lots } = setup();
    layer.setMarkers(lots, []);
    const [fill, lines] = group.children;
    const colors = fill.geometry.getAttribute('color');
    const strokes = lines.geometry.getAttribute('instancePaint');
    const widths = lines.geometry.getAttribute('instanceWidth');
    const focus = layer.getFocus('a');
    expect(fill.visible).toBe(false);
    project.mockClear();
    colors.clearUpdateRanges();
    strokes.clearUpdateRanges();
    const widthVersion = widths.version;

    // A recommended lot outside the filter still dims in perf-lite mode.
    const styled = styleLotMarkers(lots, {
      lotIds: new Set(['a', 'b']), visibleIds: new Set(['b']), recommendedIds: new Set(['a']),
    });
    layer.setMarkers(styled, []);
    expect(fill.visible).toBe(true);
    expect(colors.getW(0)).toBeCloseTo(0.42);
    expect(strokes.getW(0)).toBeCloseTo(0.3);
    expect(colors.getW(colors.count - 1)).toBe(0);
    expect(colors.updateRanges).toEqual([{ start: 0, count: colors.count * 2 }]);
    expect(strokes.updateRanges).toEqual([{ start: 0, count: strokes.count * 2 }]);
    expect(widths.version).toBe(widthVersion);

    layer.setHovered('a');
    expect(colors.getW(0)).toBeCloseTo(0.58);
    layer.setSelected('b', '#ff0000');
    expect(colors.getX(colors.count - 1)).toBeCloseTo(new Color('#ff0000').r);
    expect(colors.getW(colors.count - 1)).toBeCloseTo(0.3);
    layer.setHovered(null);
    layer.setSelected(null);
    expect(strokes.getW(0)).toBeCloseTo(0.3);
    expect(colors.getW(colors.count - 1)).toBe(0);
    layer.setMarkers(lots, []);
    expect(fill.visible).toBe(false);
    expect(group.children).toEqual([fill, lines]);
    expect(layer.getFocus('a')).toBe(focus);
    expect(project).not.toHaveBeenCalled();
    layer.destroy();
  });

  it('reuses hidden geometry and rebuilds when the texture or coordinates change', () => {
    const { layer, group, viewer, project, lots } = setup();
    layer.setMarkers(lots, []);
    const [fill, lines] = group.children;
    const hiddenLots = lots.map((marker) => ({ ...marker, visible: false }));
    layer.setMarkers(hiddenLots, []);
    layer.setSelected('a');
    expect(fill.geometry.getAttribute('color').getW(0)).toBe(0);
    expect(lines.geometry.getAttribute('instancePaint').getW(0)).toBe(0);
    layer.setMarkers(lots, []);
    expect(fill.geometry.getAttribute('color').getW(0)).toBeCloseTo(0.3);

    project.mockClear();
    viewer.state.textureData = { ...viewer.state.textureData };
    layer.setMarkers(lots, []);
    expect(project).toHaveBeenCalled();
    const [reprojected] = group.children;
    expect(reprojected).not.toBe(fill);

    layer.setMarkers([{ ...lots[0], polygonPixels: [[20, 0], [24, 0], [24, 4]] }, ...lots.slice(1)], []);
    expect(group.children[0]).not.toBe(reprojected);
    layer.destroy();
  });

  it('picks the top visible fill across the seam and ignores inactive batches', () => {
    const { layer, viewer, lots } = setup();
    const seam = { ...lots[0], polygonPixels: [[597, 1], [3, 1], [3, 5], [597, 5]] };
    const overlap = { ...seam, id: 'overlap' };
    layer.setMarkers([seam, lots[1], overlap], []);
    expect(layer.pick({ textureX: 0, textureY: 3 })).toBe(layer.getFocus('overlap'));
    expect(layer.pick({ textureX: 599, textureY: 3 })?.id).toBe('overlap');
    expect(layer.pick({ textureX: 300, textureY: 3 })).toBeNull();
    expect(layer.pick({ textureX: 0, textureY: 0 })).toBeNull();

    // Filter paint and visibility have different effects on the hit area.
    layer.setMarkers([{ ...seam, className: 'psv-marker--lot-dimmed' }, { ...overlap, visible: false }], []);
    expect(layer.pick({ textureX: 0, textureY: 3 })?.id).toBe('a');
    layer.setVisible(false);
    expect(layer.pick({ textureX: 0, textureY: 3 })).toBeNull();
    layer.setVisible(true);
    viewer.state.textureData = { ...viewer.state.textureData };
    expect(layer.pick({ textureX: 0, textureY: 3 })).toBeNull();
    layer.destroy();
  });
});
