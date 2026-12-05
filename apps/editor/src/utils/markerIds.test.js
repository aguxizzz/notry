import { describe, expect, test } from 'vitest';
import {
  FIRST_TEMP_POINT_ID, PREFIX, calibPointId, domSelectorForPrefix, editCornerId, editMidpointId,
  ghostId, isCalibrationMarker, isSurfaceMarker, markerIdFromDomId, parseCalibPointId,
  parseEditCornerId, parseEditMidpointId, projectedSurfaceId, selectableAnnotationId,
} from './markerIds.js';

const UUID = '3f2b9c1e-8a4d-4f6b-9c2e-1a2b3c4d5e6f';

describe('ids indexados (dueño con guiones)', () => {
  test('esquina: ida y vuelta con un UUID como dueño', () => {
    const id = editCornerId(UUID, 7);
    expect(id).toBe(`edit-corner-${UUID}-7`);
    expect(parseEditCornerId(id)).toEqual({ ownerId: UUID, index: 7 });
  });

  test('punto medio', () => {
    expect(parseEditMidpointId(editMidpointId('polygon-abc', 0))).toEqual({ ownerId: 'polygon-abc', index: 0 });
  });

  test('un prefijo no confunde al otro', () => {
    expect(parseEditCornerId(editMidpointId('x', 1))).toBeNull();
  });

  test('ids mal formados devuelven null', () => {
    expect(parseEditCornerId('edit-corner-sinindice')).toBeNull();
    expect(parseEditCornerId('edit-corner-x-abc')).toBeNull();
    expect(parseEditCornerId(undefined)).toBeNull();
  });
});

describe('calibración', () => {
  test('punto de calibración: ida y vuelta', () => {
    expect(parseCalibPointId(calibPointId(UUID))).toBe(UUID);
    expect(parseCalibPointId('calib-pending-0')).toBeNull();
  });

  test('isCalibrationMarker cubre puntos, pendientes y la línea', () => {
    expect(isCalibrationMarker(calibPointId('a'))).toBe(true);
    expect(isCalibrationMarker('calib-pending-0')).toBe(true);
    expect(isCalibrationMarker('calib-link')).toBe(true);
    expect(isCalibrationMarker('L1')).toBe(false);
  });
});

describe('selección', () => {
  test('un fantasma selecciona el lote real', () => {
    expect(selectableAnnotationId(ghostId(UUID))).toBe(UUID);
    expect(selectableAnnotationId(UUID)).toBe(UUID);
  });

  test('el primer punto del trazo', () => {
    expect(FIRST_TEMP_POINT_ID).toBe('temp-pt-0');
  });
});

describe('superficies', () => {
  // A projected surface receives background clicks instead of lot selection.
  test('solo reconoce el fondo proyectado', () => {
    expect(isSurfaceMarker(projectedSurfaceId(0))).toBe(true);
    expect(isSurfaceMarker('lot-1')).toBe(false);
    expect(isSurfaceMarker(undefined)).toBe(false);
  });
});

describe('DOM de PSV', () => {
  test('saca el prefijo psv-marker-', () => {
    expect(markerIdFromDomId(`psv-marker-${editCornerId('L1', 2)}`)).toBe('edit-corner-L1-2');
    expect(markerIdFromDomId('otro')).toBe('otro');
  });

  test('selector por prefijo', () => {
    expect(domSelectorForPrefix(PREFIX.editCorner)).toBe('[id^="psv-marker-edit-corner-"]');
  });
});
