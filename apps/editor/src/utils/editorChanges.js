import { normalizeGeoSurfaces } from './geoSurfaces.js';

// Única detección de "cambios sin guardar": la usan el indicador del
// DocumentBar, el auto-guardado del borrador y el "Guardar todo".
//
// `current` y `saved` tienen la misma forma:
//   { annotations, calibrationPoints, geoCalibrationPoints, renderSurfaces, geoSurfaces }

const differs = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
const textOnly = annotations => (annotations ?? []).filter(a => a.type === 'text');
// Sin dibujos guardados (null del back, o un loteo de antes de verdes/agua/
// perímetro) es lo mismo que listas vacías.
const geoShapes = s => normalizeGeoSurfaces(s);

export function detectChanges(current, saved) {
  return {
    annotations: differs(current.annotations ?? [], saved.annotations ?? []),
    text: differs(textOnly(current.annotations), textOnly(saved.annotations)),
    calibration: differs(current.calibrationPoints ?? [], saved.calibrationPoints ?? []),
    geoCalibration: differs(current.geoCalibrationPoints ?? [], saved.geoCalibrationPoints ?? []),
    // Layer visibility is now an explicit panorama setting and can be saved on its own.
    renderSurfaces: differs(current.renderSurfaces ?? null, saved.renderSurfaces ?? null),
    geoSurfaces: differs(geoShapes(current.geoSurfaces), geoShapes(saved.geoSurfaces)),
  };
}

export const hasUnsavedChanges = changes => (
  changes.annotations || changes.calibration || changes.geoCalibration || changes.renderSurfaces
  || changes.geoSurfaces
);
