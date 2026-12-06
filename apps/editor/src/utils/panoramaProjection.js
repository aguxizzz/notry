/**
 * Blueprint -> panorama projector.
 *
 * The naive approach — fitting a single planar homography directly from
 * blueprint (x, y) to equirectangular texture pixels — is only valid for a
 * ground plane -> rectilinear (pinhole) image mapping. Equirectangular
 * texture space is linear in yaw/pitch (the angles themselves), which is a
 * genuinely non-linear (trigonometric) relationship to a 3D ground plane —
 * so no 3x3 projective matrix can represent it exactly.
 *
 * Fix: fit the homography so its TARGET is the 3D view-ray direction
 * (unit vector on the sphere) instead of a 2D pixel or a 2D gnomonic
 * tangent-plane coordinate. A flat ground plane -> ray-direction relationship
 * really is projective (it's just "where does this ground point sit relative
 * to the camera", expressed homogeneously), and — unlike routing through a
 * single gnomonic tangent plane centered on one reference direction, which
 * is only mathematically defined within 90° of that center — this stays
 * valid over the WHOLE sphere. It only degenerates exactly at the horizon,
 * where the ray is parallel to the ground plane (points at infinity), which
 * is a real physical singularity, not an arbitrary cutoff.
 *
 * That only holds if the blueprint is a true-to-scale top view. Most plans we
 * get are illustrative renders with slightly off proportions, so with more
 * than 4 pairs no single homography hits every clicked point and the least
 * squares fit spreads the error everywhere. On top of the fit we add a
 * "rubber sheet" warp of the blueprint (see residualWarp) that makes every
 * calibration pair land exactly where it was clicked.
 */
import { computeRayHomography, applyMat3, invertHomography, isRayHomographyValid, gaussianElimination } from './homography.js';
import { textureToSpherical, sphericalToTexture, sphericalToRay, rayToSpherical } from './spherical.js';

/**
 * @param {Array<{src: [number,number], dst: [number,number]}>} correspondences
 *   src = blueprint [nx, ny] normalized; dst = panorama [textureX, textureY] pixels.
 * @param {{width: number, height: number}} panoramaDimensions
 * @returns {object|null} projector, or null if under-determined/degenerate.
 */
export function computeProjector(correspondences, panoramaDimensions) {
  if (!correspondences || correspondences.length < 4) return null;
  const { width, height } = panoramaDimensions ?? {};
  if (!width || !height) return null;

  const rayCorrespondences = correspondences.map(c => {
    const { yaw, pitch } = textureToSpherical(c.dst[0], c.dst[1], width, height);
    return { src: c.src, dst: sphericalToRay(yaw, pitch) };
  });

  const H = computeRayHomography(rayCorrespondences);
  if (!isRayHomographyValid(H)) return null;
  const Hinv = invertHomography(H);
  if (!Hinv) return null;

  const warp = residualWarp(Hinv, correspondences, rayCorrespondences);
  return { H, Hinv, warp, width, height };
}

/**
 * Thin plate spline over the blueprint that moves each calibration point to
 * where the fitted homography would need it to be to hit its clicked ray.
 * Between points the offsets blend smoothly, so lots follow the nearest
 * pairs. Returns null when there is nothing to correct (exactly 4 pairs fit
 * perfectly) or the system can't be solved.
 *
 * Working in blueprint space keeps the math flat: H(b + d) = clicked ray,
 * so d = Hinv(clicked ray) - b, and the spline interpolates d.
 */
function residualWarp(Hinv, correspondences, rayCorrespondences) {
  const centers = [];
  const offsets = [];
  correspondences.forEach((c, i) => {
    const [gx, gy, gw] = applyMat3(Hinv, rayCorrespondences[i].dst);
    // gw <= 0: by the current fit the clicked ray never meets the ground
    // (above the horizon). That pair still helps the global fit, but can't be pinned.
    if (!(gw > 1e-9)) return;
    centers.push(c.src);
    offsets.push([gx / gw - c.src[0], gy / gw - c.src[1]]);
  });
  const n = centers.length;
  // A spline needs 3 non-collinear centers for its affine part.
  if (n < 3) return null;
  // 1e-6 of the blueprint is far below a pixel on screen: no correction needed.
  if (offsets.every(([dx, dy]) => Math.hypot(dx, dy) < 1e-6)) return null;

  // Standard TPS system [K P; Pᵀ 0]·[w; a] = [d; 0], one solve per axis.
  const size = n + 3;
  const A = new Array(size * size).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) A[i * size + j] = tpsKernel(centers[i], centers[j]);
    const p = [1, centers[i][0], centers[i][1]];
    for (let k = 0; k < 3; k++) {
      A[i * size + n + k] = p[k];
      A[(n + k) * size + i] = p[k];
    }
  }
  const solve = axis => gaussianElimination(A, [...offsets.map(o => o[axis]), 0, 0, 0]);
  const cx = solve(0);
  const cy = solve(1);
  if (!cx || !cy || ![...cx, ...cy].every(Number.isFinite)) return null;
  return { centers, cx, cy };
}

// TPS radial basis r²·log(r), written as r²·log(r²)/2 to skip the sqrt.
function tpsKernel(a, b) {
  const r2 = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  return r2 > 0 ? (r2 * Math.log(r2)) / 2 : 0;
}

// Blueprint point moved by the warp; the identity when there is no warp.
function warpPoint(warp, point) {
  if (!warp) return point;
  const { centers, cx, cy } = warp;
  const n = centers.length;
  // Affine part (last 3 coefficients) plus the weighted radial terms.
  let dx = cx[n] + cx[n + 1] * point[0] + cx[n + 2] * point[1];
  let dy = cy[n] + cy[n + 1] * point[0] + cy[n + 2] * point[1];
  for (let i = 0; i < n; i++) {
    const u = tpsKernel(point, centers[i]);
    dx += cx[i] * u;
    dy += cy[i] * u;
  }
  return [point[0] + dx, point[1] + dy];
}

/**
 * @param {object} projector — from computeProjector
 * @param {[number,number]} point — [nx, ny] in blueprint space
 * @returns {[number,number]} — [textureX, textureY] in panorama space
 */
export function applyProjector(projector, point) {
  const { H, warp, width, height } = projector;
  const [wx, wy] = warpPoint(warp, point);
  const [rx, ry, rz] = applyMat3(H, [wx, wy, 1]);
  const { yaw, pitch } = rayToSpherical([rx, ry, rz]);
  const { textureX, textureY } = sphericalToTexture(yaw, pitch, width, height);
  return [textureX, textureY];
}

export function isProjectorValid(projector) {
  return Boolean(projector && isRayHomographyValid(projector.H) && projector.Hinv);
}
