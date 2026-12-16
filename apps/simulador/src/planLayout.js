// Geometry of the lot plan: how the drawing fits (and turns) inside the space it gets, where each
// lot's label goes and whether the labels have room for the installment. Pure, tested with node --test.

import { polygonLabelPoint } from '../../visor/src/map3d/amenities.js';
import { badgeLabelFromName } from '../../visor/src/loteLabels.js';

// Room around the drawing: a bit more on the sides, where the labels stick out.
const MARGIN_X = 24;
const MARGIN_Y = 12;
// Turning the drawing breaks "north is up", so it has to buy at least this much more size.
const ROTATE_GAIN = 1.1;
// Below this on-screen width, a typical lot can't hold "$ 120.000" and shows its number instead.
const AMOUNT_LABEL_MIN_PX = 72;

/**
 * Size and position of the drawing inside `box` ({ width, height }), for an image of
 * `image` ({ width, height }) px. The result is the unrotated box (CSS width/height/left/top,
 * centered) plus `angle` (0 or 90), applied as a rotation around its center.
 *
 * `landscape` forces the orientation: phones pass the device's, so north doesn't flip when the
 * browser bars make the map area squarish. Without it, the drawing turns only if that makes it
 * noticeably bigger.
 */
export function fitPlane(box, image, { landscape } = {}) {
  const scaleFor = (rotated) => {
    const width = rotated ? image.height : image.width;
    const height = rotated ? image.width : image.height;
    return Math.max(0, Math.min((box.width - MARGIN_X) / width, (box.height - MARGIN_Y) / height));
  };
  const ratio = image.width / image.height;
  // A square-ish drawing looks the same either way: never worth turning.
  const canTurn = Math.abs(ratio - 1) > 0.1;
  const rotated = canTurn && (landscape == null
    ? scaleFor(true) > scaleFor(false) * ROTATE_GAIN
    : landscape !== ratio > 1);
  const scale = scaleFor(rotated);
  const width = image.width * scale;
  const height = image.height * scale;
  return { width, height, left: (box.width - width) / 2, top: (box.height - height) / 2, angle: rotated ? 90 : 0 };
}

/**
 * Lots that can go on the plan (outline of 3+ points), each with `label` (where its tag goes,
 * normalized 0..1 like the outline) and `shortName` ("Lote 12" → "12") for compact tags.
 * Centroid math is the same in normalized space: it survives the image's own aspect ratio.
 */
export function planLots(lots) {
  return lots
    .filter((lot) => lot.outline?.length >= 3)
    .map((lot) => ({ ...lot, label: polygonLabelPoint(lot.outline), shortName: badgeLabelFromName(lot.name) }));
}

/**
 * Whether tags can show the installment amount: the median lot, as drawn on screen, has to be
 * wider than an amount tag. On a turned plan a lot's screen width is its height in the image.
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
  return widths[Math.floor(widths.length / 2)] >= AMOUNT_LABEL_MIN_PX;
}
