// Saves editor input in localStorage and rescales panorama coordinates on restore.
import { useState, useEffect } from 'react';

const scalePoints = (points, scaleX, scaleY) => Array.isArray(points)
  ? points.map((point) => Array.isArray(point) && point.length >= 2
    ? [point[0] * scaleX, point[1] * scaleY, ...point.slice(2)]
    : point)
  : points;

export function rescaleDraft(draft, currentDimensions) {
  const previous = draft.panoramaDimensions;
  if (!previous?.width || !previous?.height || !currentDimensions?.width || !currentDimensions?.height) {
    return draft;
  }
  if (previous.width === currentDimensions.width && previous.height === currentDimensions.height) {
    return draft;
  }

  const scaleX = currentDimensions.width / previous.width;
  const scaleY = currentDimensions.height / previous.height;
  const annotations = (draft.annotations ?? []).map((annotation) => {
    const next = { ...annotation };
    if (annotation.panorama_coordinates) {
      next.panorama_coordinates = scalePoints(annotation.panorama_coordinates, scaleX, scaleY);
    }
    // Borradores viejos guardaban también polygonPixels (hoy es derivado).
    if (annotation.polygonPixels && annotation.panorama_coordinates) {
      next.polygonPixels = scalePoints(annotation.polygonPixels, scaleX, scaleY);
    }
    if (annotation.panorama_anchor) {
      next.panorama_anchor = scalePoints([annotation.panorama_anchor], scaleX, scaleY)[0];
    }
    if (annotation.polylinePixels) {
      next.polylinePixels = scalePoints(annotation.polylinePixels, scaleX, scaleY);
    }
    if (annotation.position && ('textureX' in annotation.position || 'textureY' in annotation.position)) {
      next.position = {
        ...annotation.position,
        ...('textureX' in annotation.position ? { textureX: annotation.position.textureX * scaleX } : {}),
        ...('textureY' in annotation.position ? { textureY: annotation.position.textureY * scaleY } : {}),
      };
    }
    return next;
  });
  const calibrationPoints = (draft.calibrationPoints ?? []).map((point) => ({
    ...point,
    ...(point.panorama ? { panorama: scalePoints([point.panorama], scaleX, scaleY)[0] } : {}),
  }));

  // Display settings and plan surfaces do not depend on the texture dimensions.
  return { ...draft, annotations, calibrationPoints, panoramaDimensions: currentDimensions };
}

const draftHasContent = draft => (
  draft.annotations?.length > 0
  || draft.calibrationPoints?.length > 0
  || draft.geoCalibrationPoints?.length > 0
  || draft.panoramaAppearance
  || draft.renderSurfaces
  // Cualquier lista de geoSurfaces (manzanas, calles, verdes...) con algo.
  || Object.values(draft.geoSurfaces ?? {}).some(list => list?.length > 0)
);

/**
 * Borrador local (localStorage) de todo lo editable, para no perder trabajo
 * si se cierra la pestaña. `state` es { annotations, calibrationPoints,
 * geoCalibrationPoints, panoramaAppearance, geoSurfaces }; se guarda 2s después del último
 * cambio, solo si `isDirty` (detectChanges, igual que el indicador).
 */
export function useDraft({ loteoId, state, isDirty, panoramaDimensions }) {
  const [pendingDraft, setPendingDraft] = useState(null);

  const draftKey = loteoId ? `notry_draft_${loteoId}` : null;

  const saveDraft = () => {
    if (!draftKey) return;
    localStorage.setItem(draftKey, JSON.stringify({
      version: 4,
      loteoId,
      savedAt: new Date().toISOString(),
      annotations: state.annotations,
      calibrationPoints: state.calibrationPoints ?? [],
      geoCalibrationPoints: state.geoCalibrationPoints ?? [],
      panoramaAppearance: state.panoramaAppearance,
      // En coords del plano: no se reescala aunque cambie la textura.
      geoSurfaces: state.geoSurfaces,
      panoramaDimensions,
    }));
  };

  const clearDraft = () => {
    if (!draftKey) return;
    localStorage.removeItem(draftKey);
    setPendingDraft(null);
  };

  const loadDraft = (id, currentDimensions = panoramaDimensions) => {
    if (!id) return;
    const key = `notry_draft_${id}`;
    const raw = localStorage.getItem(key);
    if (!raw) return;
    try {
      const draft = JSON.parse(raw);
      if (draftHasContent(draft)) {
        setPendingDraft(rescaleDraft(draft, currentDimensions));
      }
    } catch {
      localStorage.removeItem(key);
    }
  };

  useEffect(() => {
    if (!loteoId || !isDirty) return;
    const timer = setTimeout(saveDraft, 2000);
    return () => clearTimeout(timer);
  }, [state.annotations, state.calibrationPoints, state.geoCalibrationPoints, state.panoramaAppearance, state.geoSurfaces, isDirty, loteoId, panoramaDimensions]); // eslint-disable-line react-hooks/exhaustive-deps

  return { pendingDraft, loadDraft, clearDraft };
}
