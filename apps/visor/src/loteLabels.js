// Texto de la chip que va sobre cada lote (panorama, plano, satélite y la
// lista del panel). Sale de `badge_label` del lote, que se carga en el editor
// o con el MCP; si está vacío se deriva de la manzana y el nombre ("D11").

import { annId, lotManzana } from './lotData.js';

// La píldora corta en 6 caracteres, igual que la columna del back.
const MAX_BADGE = 6;

/**
 * Código corto a partir del nombre: "Lote 12" → "12", "Lote 1 B1" → "1 B1",
 * "lote10a" → "10a". Un nombre que no empieza con "lote" queda igual.
 */
export function badgeLabelFromName(name) {
  const trimmed = (name ?? '').trim();
  // Sin el \s* obligatorio para cubrir los nombres pegados ("lote10a").
  const short = trimmed.replace(/^lote\s*/i, '').trim();
  // "Lote" a secas dejaría la chip vacía: mejor el nombre entero.
  return short || trimmed;
}

/**
 * Chip derivada cuando el lote no tiene `badge_label`: manzana + número
 * ("D" y "Lote 11" → "D11"). Si el nombre no es un número a secas ("1 B1")
 * o el resultado no entra en la píldora, queda solo lo del nombre.
 */
export function badgeLabelFromLot(name, manzana) {
  const short = badgeLabelFromName(name);
  // "Manzana D" o "Mz. D" se cargan así a veces: solo interesa el código.
  const block = (manzana ?? '').trim().replace(/^(manzana|mz\.?)\s*/i, '');
  if (!block || !/^\d+[a-z]?$/i.test(short)) return short;
  // Manzana numérica pegada al número sería ambigua ("12" + "3" = "123").
  const label = /\d$/.test(block) ? `${block}-${short}` : `${block}${short}`;
  return label.length <= MAX_BADGE ? label : short;
}

/** Map id del lote → texto de la chip. Los POIs y lotes sin nombre no entran. */
export function getLoteLabels(annotations) {
  const labels = new Map();
  for (const ann of annotations) {
    if (ann.type !== 'polygon') continue;
    const id = annId(ann);
    const label = ann.badge_label?.trim() || badgeLabelFromLot(ann.tooltip, lotManzana(ann));
    if (id && label) labels.set(id, label);
  }
  return labels;
}
