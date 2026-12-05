// Maintains the saved panorama format consumed by the public viewer.
// Geometry comes from the calibrated plan; the editor controls appearance separately.
export const DEFAULT_PANORAMA_APPEARANCE = {
  colorMode: 'light',
  manzanaOpacity: 1,
  layersVisible: { lotes: true, manzanas: true, calles: true },
};

export function normalizePanoramaAppearance(raw) {
  const defaults = DEFAULT_PANORAMA_APPEARANCE;
  return {
    colorMode: raw?.colorMode ?? defaults.colorMode,
    manzanaOpacity: raw?.manzanaOpacity ?? defaults.manzanaOpacity,
    layersVisible: { ...defaults.layersVisible, ...raw?.layersVisible },
  };
}

export function normalizeRenderSurfaces(raw) {
  const fromPlan = raw?.source === 'plan';
  // JSONB can reorder object keys. Keep a stable shape for the save comparison.
  const normalizeShapes = shapes => fromPlan
    ? (shapes ?? []).map(({ id, points }) => ({ id, points }))
    : shapes ?? [];
  return {
    manzanas: normalizeShapes(raw?.manzanas),
    calles: normalizeShapes(raw?.calles),
    ...normalizePanoramaAppearance(raw),
    ...(fromPlan && { source: 'plan' }),
  };
}

/**
 * Preserves stored manual geometry until the plan can replace it.
 * An empty projection clears a previous plan-derived publication.
 */
export function renderSurfacesForSave(appearance, projected, saved) {
  if (saved.source !== 'plan' && !projected.manzanas.length && !projected.calles.length) {
    return { ...saved, ...appearance };
  }
  return { ...projected, ...appearance, source: 'plan' };
}
