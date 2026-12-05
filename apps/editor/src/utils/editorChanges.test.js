import { describe, expect, test } from 'vitest';
import { detectChanges, hasUnsavedChanges } from './editorChanges.js';
import { DEFAULT_PANORAMA_APPEARANCE, normalizeRenderSurfaces, renderSurfacesForSave } from './renderSurfaces.js';

const defaultSurfaces = normalizeRenderSurfaces(null);
const saved = {
  annotations: [{ id: 'L1', type: 'polygon' }, { id: 'T1', type: 'text', text: 'hola' }],
  calibrationPoints: [{ _id: 'c1' }],
  geoCalibrationPoints: [],
  renderSurfaces: defaultSurfaces,
};

describe('detectChanges', () => {
  test('igual a lo guardado: sin cambios', () => {
    const changes = detectChanges({ ...saved }, saved);
    expect(hasUnsavedChanges(changes)).toBe(false);
    expect(Object.values(changes).some(Boolean)).toBe(false);
  });

  test('loteo sin cargar (todo vacío/null) contra los defaults: sin cambios', () => {
    const changes = detectChanges(
      { annotations: [], calibrationPoints: [], geoCalibrationPoints: [], renderSurfaces: null },
      { annotations: [], calibrationPoints: undefined, geoCalibrationPoints: undefined, renderSurfaces: null },
    );
    expect(hasUnsavedChanges(changes)).toBe(false);
  });

  test('un par de geo-calibración nuevo cuenta como cambio sin guardar', () => {
    const changes = detectChanges({ ...saved, geoCalibrationPoints: [{ _id: 'g1' }] }, saved);
    expect(changes.geoCalibration).toBe(true);
    expect(hasUnsavedChanges(changes)).toBe(true);
  });

  test('cambiar un texto marca annotations y text; cambiar un lote solo annotations', () => {
    const textChange = detectChanges({ ...saved, annotations: [saved.annotations[0], { ...saved.annotations[1], text: 'chau' }] }, saved);
    expect(textChange).toMatchObject({ annotations: true, text: true });
    const lotChange = detectChanges({ ...saved, annotations: [{ id: 'L1', type: 'polygon', x: 1 }, saved.annotations[1]] }, saved);
    expect(lotChange).toMatchObject({ annotations: true, text: false });
  });

  test('se puede guardar un cambio de visibilidad por sí solo', () => {
    const renderSurfaces = { ...defaultSurfaces, layersVisible: { lotes: true, manzanas: false, calles: true } };
    const changes = detectChanges({ ...saved, renderSurfaces }, saved);
    expect(changes.renderSurfaces).toBe(true);
    expect(hasUnsavedChanges(changes)).toBe(true);
  });

  test('una manzana proyectada nueva cambia la geometría del visor', () => {
    const renderSurfaces = { ...defaultSurfaces, manzanas: [{ id: 'm1', points: [[0, 0]] }] };
    const changes = detectChanges({ ...saved, renderSurfaces }, saved);
    expect(changes).toMatchObject({ renderSurfaces: true });
    expect(hasUnsavedChanges(changes)).toBe(true);
  });

  test('manzanas/calles del Satélite: null del back equivale a vacío; una calle nueva es cambio', () => {
    const empty = { manzanas: [], calles: [] };
    expect(detectChanges({ ...saved, geoSurfaces: empty }, { ...saved, geoSurfaces: null }).geoSurfaces).toBe(false);
    const geoSurfaces = { manzanas: [], calles: [{ id: 'c1', axis: [[0, 0], [1, 1]], width: 12 }] };
    const changes = detectChanges({ ...saved, geoSurfaces }, { ...saved, geoSurfaces: empty });
    expect(changes.geoSurfaces).toBe(true);
    expect(hasUnsavedChanges(changes)).toBe(true);
  });

  test('el primer guardado prioriza el plano y conserva las preferencias de Render', () => {
    const manual = { ...defaultSurfaces, colorMode: 'dark', calles: [{ id: 'manual' }] };
    const projected = { manzanas: [], calles: [{ id: 'plan', points: [[1, 1], [2, 1], [2, 2]] }] };
    const appearance = { ...DEFAULT_PANORAMA_APPEARANCE, colorMode: 'dark' };
    const output = renderSurfacesForSave(appearance, projected, manual);
    expect(output).toMatchObject({ ...projected, colorMode: 'dark', source: 'plan' });
    expect(detectChanges({ ...saved, renderSurfaces: output }, { ...saved, renderSurfaces: manual }).renderSurfaces)
      .toBe(true);

    // El back puede devolver las mismas claves JSONB en distinto orden.
    const reloaded = normalizeRenderSurfaces({
      ...output, calles: [{ points: projected.calles[0].points, id: 'plan' }],
    });
    expect(hasUnsavedChanges(detectChanges({ ...saved, renderSurfaces: output }, { ...saved, renderSurfaces: reloaded })))
      .toBe(false);
  });

  test('sin proyección conserva los dibujos legacy y vacía una publicación derivada anterior', () => {
    const manual = { ...defaultSurfaces, calles: [{ id: 'manual' }] };
    const empty = { manzanas: [], calles: [] };
    const appearance = { ...DEFAULT_PANORAMA_APPEARANCE, manzanaOpacity: 0.5 };
    // A new appearance can be published while an existing manual drawing is preserved.
    expect(renderSurfacesForSave(appearance, empty, manual)).toEqual({ ...manual, ...appearance });
    expect(renderSurfacesForSave(appearance, empty, { ...manual, source: 'plan' }))
      .toMatchObject({ ...empty, source: 'plan' });
  });
});
