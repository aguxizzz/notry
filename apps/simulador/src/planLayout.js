// Geometry of the lot plan: how the drawing fits (and turns, and zooms on a stage) inside the space
// it gets, where each lot's label goes and whether the labels have room for the installment.
// Pure, tested with node --test.

import { polygonLabelPoint } from '../../visor/src/map3d/amenities.js';
import { lotBadgeLabel } from '../../visor/src/loteLabels.js';

// Room around the drawing: a bit more on the sides, where the labels stick out.
const MARGIN_X = 24;
const MARGIN_Y = 12;
// Turning the drawing breaks "north is up", so it has to buy at least this much more size.
const ROTATE_GAIN = 1.1;
// Below this on-screen width, a typical lot can't hold "$ 120.000" and shows its number instead.
const AMOUNT_LABEL_MIN_PX = 72;
// Share of the narrowest lots allowed to be too thin for an amount (a corner lot, an odd shape).
const NARROW_SHARE = 0.1;
// The whole drawing, in the normalized 0..1 space of the outlines.
const FULL_AREA = { x0: 0, y0: 0, x1: 1, y1: 1 };
// Air around a stage's lots when zooming on it, as a share of the drawing: the outer lots'
// tags stick out of their outline and shouldn't touch the edge.
const STAGE_PAD = 0.02;

/**
 * Size and position of the drawing inside `box` ({ width, height }), for an image of
 * `image` ({ width, height }) px. The result is the unrotated box (CSS width/height/left/top)
 * plus `angle` (0 or 90) and the point it turns around (`originX`/`originY`, 0..1 of the image).
 *
 * `focus` ({ x0, y0, x1, y1 }, normalized) is the part of the drawing that has to fit: a stage
 * zooms in on its lots and the rest overflows the box. Without it, the whole drawing fits.
 * The focus center lands on the box center and the drawing turns around it, so it stays put.
 *
 * `landscape` forces the orientation: phones pass the device's, so north doesn't flip when the
 * browser bars make the map area squarish. Without it, the drawing turns only if that makes it
 * noticeably bigger.
 */
export function fitPlane(box, image, { landscape, focus = FULL_AREA } = {}) {
  const areaWidth = image.width * (focus.x1 - focus.x0);
  const areaHeight = image.height * (focus.y1 - focus.y0);
  const scaleFor = (rotated) => {
    const width = rotated ? areaHeight : areaWidth;
    const height = rotated ? areaWidth : areaHeight;
    return Math.max(0, Math.min((box.width - MARGIN_X) / width, (box.height - MARGIN_Y) / height));
  };
  const ratio = areaWidth / areaHeight;
  // A square-ish drawing looks the same either way: never worth turning.
  const canTurn = Math.abs(ratio - 1) > 0.1;
  const rotated = canTurn && (landscape == null
    ? scaleFor(true) > scaleFor(false) * ROTATE_GAIN
    : landscape !== ratio > 1);
  const scale = scaleFor(rotated);
  const width = image.width * scale;
  const height = image.height * scale;
  const originX = (focus.x0 + focus.x1) / 2;
  const originY = (focus.y0 + focus.y1) / 2;
  return {
    width,
    height,
    left: box.width / 2 - originX * width,
    top: box.height / 2 - originY * height,
    angle: rotated ? 90 : 0,
    originX,
    originY,
  };
}

/**
 * The stages (lot `sector`, one per loteo) drawn on the plan, each with the `bounds` of all its
 * outlined lots, padded and normalized: what fitPlane zooms in on. Sorted by name. Empty when
 * there's a single stage, since then there's nothing to pick. Uses every lot of the project, not
 * only the ones in budget, so the frame doesn't move while the buyer drags the slider.
 */
export function planStages(lots) {
  const byStage = new Map();
  for (const lot of lots) {
    if (!lot.sector || !(lot.outline?.length >= 3)) continue;
    const points = byStage.get(lot.sector) ?? [];
    points.push(...lot.outline);
    byStage.set(lot.sector, points);
  }
  if (byStage.size < 2) return [];
  return [...byStage].sort(([a], [b]) => a.localeCompare(b, 'es')).map(([name, points]) => {
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    return {
      name,
      bounds: {
        x0: Math.max(0, Math.min(...xs) - STAGE_PAD),
        y0: Math.max(0, Math.min(...ys) - STAGE_PAD),
        x1: Math.min(1, Math.max(...xs) + STAGE_PAD),
        y1: Math.min(1, Math.max(...ys) + STAGE_PAD),
      },
    };
  });
}

/**
 * Lots that can go on the plan (outline of 3+ points), each with `label` (where its tag goes,
 * normalized 0..1 like the outline) and `chip` for compact tags: the lot's own badge, or manzana
 * + number ("D" and "Lote 12" → "D12") like in the visor, since numbers repeat across manzanas.
 * Centroid math is the same in normalized space: it survives the image's own aspect ratio.
 */
export function planLots(lots) {
  return lots
    .filter((lot) => lot.outline?.length >= 3)
    .map((lot) => ({ ...lot, label: polygonLabelPoint(lot.outline), chip: lotBadgeLabel(lot.badgeLabel, lot.name, lot.manzana) }));
}

/**
 * Whether tags can show the installment amount: all but the narrowest tenth of the lots, as
 * drawn on screen, have to be wider than an amount tag. Not the median: a zoomed stage can mix a
 * block of wide lots with one of narrow ones, and the narrow block's amounts would overlap.
 * On a turned plan a lot's screen width is its height in the image.
 */
export function labelsFitAmounts(lots, plane) {
  if (!lots.length) return true;
  const widths = lots.map((lot) => {
    const xs = lot.outline.map(([x]) => x);
    const ys = lot.outline.map(([, y]) => y);
    return plane.angle
      ? (Math.max(...ys) - Math.min(...ys)) * plane.height
      : (Math.max(...xs) - Math.min(...xs)) * plane.width;
  }).sort((a, b) => a - b);
  return widths[Math.floor(widths.length * NARROW_SHARE)] >= AMOUNT_LABEL_MIN_PX;
}
