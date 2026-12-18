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
 * plus `angle` (0 or 90) and the point it turns around (`originX`/`originY`, 0..1 of the image),
 * and the camera it came from (`scale`, see placePlane), which is what the stage change animates.
 *
 * `focus` ({ x0, y0, x1, y1 }, normalized) is the part of the drawing that has to fit: a stage
 * zooms in on its lots and the rest overflows the box. Without it, the whole drawing fits.
 * The focus center lands on the box center and the drawing turns around it, so it stays put.
 *
 * `landscape` forces the orientation: phones pass the device's, so north doesn't flip when the
 * browser bars make the map area squarish. Without it, the drawing turns only if that makes it
 * noticeably bigger.
 *
 * `fill`: see placePlane. Phones pass it; desktop crops the photo around the focus instead.
 */
export function fitPlane(box, image, { landscape, focus = FULL_AREA, fill = false } = {}) {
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
  const camera = {
    scale: scaleFor(rotated),
    originX: (focus.x0 + focus.x1) / 2,
    originY: (focus.y0 + focus.y1) / 2,
    angle: rotated ? 90 : 0,
  };
  return placePlane(box, image, camera, { fill });
}

/**
 * The drawing's CSS box for a `camera` ({ scale, originX, originY, angle }): `scale` px of the
 * box per image px, the image point at the box center and the turn around it. Keeps the camera
 * fields so a later animation can start from what's on screen.
 *
 * With `fill`, the drawing slides (never zooms) so it covers the box on each axis where it's big
 * enough: a stage near the drawing's edge, centered, left a strip of dotted background beside it.
 * The focus still fits, since it lies inside the drawing and the drawing only moves toward it.
 */
export function placePlane(box, image, camera, { fill = false } = {}) {
  const { scale, originX, originY, angle } = camera;
  const width = image.width * scale;
  const height = image.height * scale;
  let shiftX = 0;
  let shiftY = 0;
  if (fill) {
    // On-screen extent of the drawing around the box center. CSS rotate(90deg) turns clockwise:
    // the image's top edge ends up on the right, its left edge on top.
    const turned = angle >= 45;
    const [left, right] = turned ? [(1 - originY) * height, originY * height] : [originX * width, (1 - originX) * width];
    const [above, below] = turned ? [originX * width, (1 - originX) * width] : [originY * height, (1 - originY) * height];
    shiftX = coverShift(box.width / 2 - left, box.width / 2 + right, box.width);
    shiftY = coverShift(box.height / 2 - above, box.height / 2 + below, box.height);
  }
  return {
    width,
    height,
    left: box.width / 2 - originX * width + shiftX,
    top: box.height / 2 - originY * height + shiftY,
    ...camera,
  };
}

/** How far to move a span [start, end] so it covers [0, size], or 0 if it's too short to. */
function coverShift(start, end, size) {
  if (end - start < size) return 0;
  if (start > 0) return -start;
  if (end < size) return size - end;
  return 0;
}

/** The smallest bounds holding both `a` and `b` (normalized { x0, y0, x1, y1 }). */
export function unionBounds(a = FULL_AREA, b = FULL_AREA) {
  return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}

/**
 * The photo's crop on desktop ([top, right, bottom, left] insets, 0..1 of the drawing): a stage
 * near one edge would leave extra scenery on the opposite side, so the nearer edge is mirrored
 * across the focus on both axes and the visible photo stays centered on it, turned or not.
 */
export function photoCrop({ originX, originY }) {
  return [
    Math.max(0, 2 * originY - 1),
    Math.max(0, 1 - 2 * originX),
    Math.max(0, 1 - 2 * originY),
    Math.max(0, 2 * originX - 1),
  ];
}

/** Open to both stages by halfway, then close around the destination without snapping either edge. */
export function tweenCrop(from, to, t) {
  const weight = Math.cos(Math.PI * t) ** 2;
  return from.map((start, side) => {
    const open = Math.min(start, to[side]);
    return open + ((t < 0.5 ? start : to[side]) - open) * weight;
  });
}

/**
 * CSS matrix() that makes an element laid out as `base` (a placePlane result, with
 * transform-origin 0 0) show up on screen as `plane`. A glide lays the drawing out once and moves
 * only this transform: resizing it every frame re-scaled and repainted the whole photo, which
 * lagged and flickered.
 */
export function planeMatrix(base, plane) {
  const k = plane.scale / base.scale;
  const rad = (plane.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // plane turns around its origin (in its own px), then sits at its left/top.
  const ox = plane.originX * plane.width;
  const oy = plane.originY * plane.height;
  const e = plane.left + ox - (cos * ox - sin * oy) - base.left;
  const f = plane.top + oy - (sin * ox + cos * oy) - base.top;
  return [k * cos, k * sin, -k * sin, k * cos, e, f];
}

/**
 * The camera `t` (0..1, already eased) of the way from `from` to `to`. Center and angle move
 * straight; the zoom goes in log steps so it feels even, and dips on the way to `wideScale` at
 * the middle (when that's farther out), so the buyer sees both stages and where the new one is.
 */
export function tweenCamera(from, to, t, wideScale = Infinity) {
  const lerp = (a, b) => a + (b - a) * t;
  const logFrom = Math.log(from.scale);
  const logTo = Math.log(to.scale);
  const dip = Math.min(0, Math.log(wideScale) - (logFrom + logTo) / 2);
  return {
    scale: Math.exp(lerp(logFrom, logTo) + dip * Math.sin(Math.PI * t)),
    originX: lerp(from.originX, to.originX),
    originY: lerp(from.originY, to.originY),
    angle: lerp(from.angle, to.angle),
  };
}

/** Interpolate the already fitted screen anchors. Reapplying phone edge constraints mid-turn
 * would switch axes at 45 degrees or drop the offset as soon as the photo got too small. */
export function tweenPlane(from, to, t, wideScale) {
  const camera = tweenCamera(from, to, t, wideScale);
  const width = from.width * camera.scale / from.scale;
  const height = from.height * camera.scale / from.scale;
  const x = (p) => p.left + p.originX * p.width;
  const y = (p) => p.top + p.originY * p.height;
  return {
    ...camera, width, height,
    left: x(from) + (x(to) - x(from)) * t - camera.originX * width,
    top: y(from) + (y(to) - y(from)) * t - camera.originY * height,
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

// Simulations copy each lot but keep its immutable outline. A WeakMap lets the browser
// release old drawings when a project refresh replaces their coordinate arrays.
const geometryByOutline = new WeakMap();

/** Only cache what depends on the drawing. Prices and badges can change independently. */
function outlineGeometry(outline) {
  const cached = geometryByOutline.get(outline);
  if (cached) return cached;

  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  const geometry = {
    svgPoints: outline.map((point) => point.join(',')).join(' '),
    label: polygonLabelPoint(outline),
    normalizedWidth: Math.max(...xs) - Math.min(...xs),
    normalizedHeight: Math.max(...ys) - Math.min(...ys),
  };
  geometryByOutline.set(outline, geometry);
  return geometry;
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
    .map((lot) => ({
      ...lot,
      ...outlineGeometry(lot.outline),
      chip: lotBadgeLabel(lot.badgeLabel, lot.name, lot.manzana),
    }));
}

/**
 * Whether tags can show the installment amount: all but the narrowest tenth of the lots, as
 * drawn on screen, have to be wider than an amount tag. Not the median: a zoomed stage can mix a
 * block of wide lots with one of narrow ones, and the narrow block's amounts would overlap.
 * On a turned plan a lot's screen width is its height in the image.
 */
export function labelsFitAmounts(lots, plane) {
  if (!lots.length) return true;
  const widths = lots.map((lot) => plane.angle
    ? lot.normalizedHeight * plane.height
    : lot.normalizedWidth * plane.width
  ).sort((a, b) => a - b);
  return widths[Math.floor(widths.length * NARROW_SHARE)] >= AMOUNT_LABEL_MIN_PX;
}
