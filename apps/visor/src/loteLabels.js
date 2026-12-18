// Texto de la chip que va sobre cada lote (panorama, plano, satélite y la
// lista del panel). Sale de `badge_label` del lote, que se carga en el editor
// o con el MCP; si está vacío se deriva de la manzana y el nombre ("D11").

import { annId, lotManzana } from './lotData.js';

// La píldora corta en 6 caracteres, igual que la columna del back.
const MAX_BADGE = 6;

/**
 * El nombre del lote en otro idioma: el back lo guarda como "Lote 12" y fuera del español
 * se cambia solo la palabra ("Lot 12", "Grundstück 12"). Un nombre propio ("Casa del lago") queda igual.
 */
export function localizeLotName(name, word) {
  // Solo "lote" seguido de espacio, número o nada: "Loteo norte" no es un lote.
  return (name ?? '').replace(/^lote(?=\s|\d|$)/i, word);
}

/**
 * Código corto a partir del nombre: "Lote 12" → "12", "Lote 1 B1" → "1 B1",
 * "lote10a" → "10a". Un nombre que no empieza con "lote" queda igual. También
 * entiende el nombre traducido por localizeLotName ("Lot 12", "Grundstück 12").
 */
export function badgeLabelFromName(name) {
  const trimmed = (name ?? '').trim();
  // Sin el \s* obligatorio para cubrir los nombres pegados ("lote10a"). Las palabras
  // traducidas piden espacio o número detrás, así "Lotus 3" no pierde letras.
  const short = trimmed.replace(/^(?:lote|(?:lot|grundstück)(?=[\s\d]))\s*/i, '').trim();
  // "Lote" a secas dejaría la chip vacía: mejor el nombre entero.
  return short || trimmed;
}

/** Código de la manzana: "Manzana D" o "Mz. D" se cargan así a veces y solo interesa "D". */
export function manzanaCode(manzana) {
  return (manzana ?? '').trim().replace(/^(manzana|mz\.?)\s*/i, '');
}

/**
 * Chip derivada cuando el lote no tiene `badge_label`: manzana + número
 * ("D" y "Lote 11" → "D11"). Si el nombre no es un número a secas ("1 B1")
 * o el resultado no entra en la píldora, queda solo lo del nombre.
 */
export function badgeLabelFromLot(name, manzana) {
  const short = badgeLabelFromName(name);
  const block = manzanaCode(manzana);
  if (!block || !/^\d+[a-z]?$/i.test(short)) return short;
  // Manzana numérica pegada al número sería ambigua ("12" + "3" = "123").
  const label = /\d$/.test(block) ? `${block}-${short}` : `${block}${short}`;
  return label.length <= MAX_BADGE ? label : short;
}

/**
 * Texto de la chip de un lote: su `badge_label` si lo cargaron, si no el derivado de
 * manzana y nombre. Lo usan el visor y el plano del simulador.
 */
export function lotBadgeLabel(badgeLabel, name, manzana) {
  return badgeLabel?.trim() || badgeLabelFromLot(name, manzana);
}

/** Map id del lote → texto de la chip. Los POIs y lotes sin nombre no entran. */
export function getLoteLabels(annotations) {
  const labels = new Map();
  for (const ann of annotations) {
    if (ann.type !== 'polygon') continue;
    const id = annId(ann);
    const label = lotBadgeLabel(ann.badge_label, ann.tooltip, lotManzana(ann));
    if (id && label) labels.set(id, label);
  }
  return labels;
}
