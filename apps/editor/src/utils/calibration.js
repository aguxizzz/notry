export const BLUEPRINT_CLOSE_THRESHOLD = 0.025;
export const PANORAMA_CLOSE_THRESHOLD = 12;
// 4 pares es el mínimo para la proyección y se marcan en una tanda. Después se
// pueden sumar de a uno: el ajuste los promedia, lo que ayuda cuando el plano
// no es exacto o el terreno no es plano. El tope evita llenar de puntos sueltos.
export const MIN_CALIBRATION_PAIRS = 4;
export const MAX_CALIBRATION_PAIRS = 12;

// Los puntos que vienen del backend o de un borrador viejo pueden no tener
// `_id` (lo usan los markers para identificar el par).
export const withPairIds = points => (points ?? []).map(p => (p._id ? p : { ...p, _id: crypto.randomUUID() }));

/**
 * Fase de juntar puntos en el plano. El tamaño del lote es lo que falta
 * para llegar a 4 pares (fijo durante toda la fase, porque los pares solo
 * cambian al emparejar); con 4 o más, los extra van de a uno. Devuelve null
 * si ya está el tope de pares.
 */
export const calibrationBatchSize = pairCount => Math.max(1, MIN_CALIBRATION_PAIRS - pairCount);

export function queueBlueprintPoint(pairs, pending, point) {
  if (pairs.length >= MAX_CALIBRATION_PAIRS) return null;
  const nextPending = [...pending, point];
  return { pending: nextPending, batchFull: nextPending.length >= calibrationBatchSize(pairs.length) };
}

/**
 * Fase de emparejar en el panorama: el click se empareja con el punto del
 * plano más viejo todavía en cola, en el mismo orden en que se pusieron.
 * Devuelve null si no hay nada en cola.
 */
export function matchPanoramaPoint(pairs, pending, point, id) {
  if (pending.length === 0) return null;
  const pair = { _id: id, blueprint: pending[0], panorama: point };
  const nextPairs = [...pairs, pair];
  const nextPending = pending.slice(1);
  return {
    pairs: nextPairs,
    pending: nextPending,
    batchDone: nextPending.length === 0,
    calibrationComplete: nextPending.length === 0 && nextPairs.length >= MIN_CALIBRATION_PAIRS,
  };
}

/**
 * Mueve un lado (plano o panorama) de un par. El plano está normalizado a
 * [0, 1] y se acota; el panorama está en pixeles de textura y NO se acota.
 */
export function moveCalibrationPoint(pairs, pairId, view, [x, y]) {
  const point = view === 'blueprint' ? [clamp01(x), clamp01(y)] : [x, y];
  return pairs.map(p => (p._id === pairId ? { ...p, [view]: point } : p));
}

const clamp01 = v => Math.max(0, Math.min(1, v));

export function isCalibrationPairTooClose(existingPair, blueprintPoint, panoramaPoint) {
  if (!existingPair?.blueprint || !existingPair?.panorama) return false;

  const blueprintDistance = Math.hypot(
    existingPair.blueprint[0] - blueprintPoint[0],
    existingPair.blueprint[1] - blueprintPoint[1],
  );
  const panoramaDistance = Math.hypot(
    existingPair.panorama[0] - panoramaPoint[0],
    existingPair.panorama[1] - panoramaPoint[1],
  );

  return blueprintDistance < BLUEPRINT_CLOSE_THRESHOLD
    && panoramaDistance < PANORAMA_CLOSE_THRESHOLD;
}
