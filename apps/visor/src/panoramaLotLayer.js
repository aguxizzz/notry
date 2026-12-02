// Draws the panorama's lot fills and normalized border chains in PSV's scene.
// Marker configs are the source of truth for geometry, visibility and paint.
import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

// PSV's camera is inside the sphere. Subdivide long arcs so large polygons
// stay near the shell, including when the camera looks across the horizon.
const RADIUS = 10;
const MIN_EDGE_DOT = Math.cos(THREE.MathUtils.degToRad(10));
const OVERLAY = { transparent: true, depthTest: false, depthWrite: false };
const classes = (marker) => marker.className?.split(/\s+/) ?? [];
// Only lot fills and borders share this class. Badges still use PSV markers.
export const isPanoramaLotShape = (marker) => classes(marker).includes('psv-marker--lot');

/** Put consecutive vertices on the same side of the panorama seam for Earcut. */
function unwrapRing(points, width) {
  let previous = points[0][0];
  return points.map(([x, y]) => {
    previous = x + Math.round((previous - x) / width) * width;
    return new THREE.Vector2(previous, y);
  });
}

function midpoint(a, b) {
  // A point on the great-circle arc projects onto the same screen line as PSV.
  return a.clone().add(b).normalize();
}

/** Split the longest edge first. Neighbors bisect shared edges the same way. */
function appendTriangle(a, b, c, positions, colors, rgba) {
  const ab = a.dot(b);
  const bc = b.dot(c);
  const ca = c.dot(a);
  const shortestDot = Math.min(ab, bc, ca);
  if (shortestDot >= MIN_EDGE_DOT) {
    for (const p of [a, b, c]) {
      positions.push(p.x * RADIUS, p.y * RADIUS, p.z * RADIUS);
      colors.push(...rgba);
    }
    return;
  }
  if (shortestDot < ab) {
    if (shortestDot === bc) return appendTriangle(b, c, a, positions, colors, rgba);
    return appendTriangle(c, a, b, positions, colors, rgba);
  }
  const mid = midpoint(a, b);
  if (!mid.lengthSq()) return; // Antipodal points have no unique connecting arc.
  appendTriangle(a, mid, c, positions, colors, rgba);
  appendTriangle(mid, b, c, positions, colors, rgba);
}

function appendSegment(a, b, positions) {
  const dot = a.dot(b);
  if (dot > 1 - 1e-12) return; // Avoid a zero-length segment in LineMaterial.
  if (dot < MIN_EDGE_DOT) {
    const mid = midpoint(a, b);
    if (!mid.lengthSq()) return;
    appendSegment(a, mid, positions);
    appendSegment(mid, b, positions);
    return;
  }
  positions.push(a.x * RADIUS, a.y * RADIUS, a.z * RADIUS, b.x * RADIUS, b.y * RADIUS, b.z * RADIUS);
}

/** Marker paint uses CSS rgba strings. Three parses RGB in the sRGB space. */
function readPaint(paint, opacity = 1) {
  if (!paint || paint === 'none' || paint === 'transparent') return [0, 0, 0, 0];
  const rgba = paint.match(/^rgba\(([^,]+,[^,]+,[^,]+),\s*([\d.]+)\)$/);
  const color = new THREE.Color(rgba ? `rgb(${rgba[1]})` : paint);
  return [color.r, color.g, color.b, opacity * (rgba ? Number(rgba[2]) : 1)];
}

/** Build a batch of fills and a line batch per stroke style. */
function buildMeshes(viewer, markers, focus, { backdrop, lite }) {
  const { dataHelper } = viewer;
  const pano = viewer.state.textureData.panoData;
  const positions = [];
  const colors = [];
  const strokes = new Map();
  for (const marker of markers) {
    const points = marker.polygonPixels ?? marker.polylinePixels;
    if (!points?.length || points.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y))) continue;

    // PSV accounts for cropped textures and panorama pose before projecting.
    const angles = points.map(([textureX, textureY]) => dataHelper.textureCoordsToSphericalCoords({ textureX, textureY }));
    const directions = angles.map((position) => dataHelper.sphericalCoordsToVector3(position).normalize());
    const paint = marker.svgStyle ?? {};
    const recommended = classes(marker).includes('psv-marker--lot-recommended');

    if (marker.polygonPixels) {
      if (!backdrop) {
        // The camera fallback uses the same spherical center and outline as PSV.
        const center = directions.reduce((sum, p) => sum.add(p), new THREE.Vector3());
        focus.set(marker.id, {
          definition: [angles.map(({ yaw, pitch }) => [yaw, pitch])],
          state: { position: dataHelper.vector3ToSphericalCoords(center.normalize()) },
        });
      }
      const rgba = readPaint(recommended ? 'rgba(197,160,89,0.42)' : paint.fill, paint.fillOpacity);
      if (marker.visible !== false && rgba[3] > 0) {
        // Partial panoramas have no visible seam to unwrap.
        const ring = pano.croppedWidth === pano.fullWidth
          ? unwrapRing(points, pano.fullWidth)
          : points.map(([x, y]) => new THREE.Vector2(x, y));
        for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring, [])) {
          appendTriangle(directions[a], directions[b], directions[c], positions, colors, rgba);
        }
      }
    }

    const stroke = recommended && lite ? 'rgba(197,160,89,0.95)' : paint.stroke;
    if (marker.visible === false || !stroke || stroke === 'none') continue;
    const linewidth = Number(paint.strokeWidth ?? 1);
    const key = `${linewidth}:${stroke}`;
    if (!strokes.has(key)) strokes.set(key, { stroke, linewidth, positions: [] });
    const segments = strokes.get(key).positions;
    for (let i = 1; i < directions.length; i += 1) appendSegment(directions[i - 1], directions[i], segments);
    if (marker.polygonPixels) appendSegment(directions.at(-1), directions[0], segments);
  }

  // Keep the existing layer order: backdrop, lots, then HTML badges/POIs.
  const order = backdrop ? 1 : 3;
  const meshes = [];
  if (positions.length) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    const fill = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      ...OVERLAY, vertexColors: true, side: THREE.DoubleSide, forceSinglePass: true,
    }));
    fill.renderOrder = order;
    meshes.push(fill);
  }
  for (const batch of strokes.values()) {
    if (!batch.positions.length) continue;
    const [r, g, b, opacity] = readPaint(batch.stroke);
    const geometry = new LineSegmentsGeometry().setPositions(batch.positions);
    const material = new LineMaterial({
      ...OVERLAY, color: new THREE.Color(r, g, b), opacity, linewidth: batch.linewidth,
    });
    const lines = new LineSegments2(geometry, material);
    // Screen-space line width can extend outside the geometry's world bounds.
    lines.frustumCulled = false;
    lines.renderOrder = order + 1;
    meshes.push(lines);
  }
  // PSV's click raycaster should still hit the panorama and its own objects.
  for (const mesh of meshes) mesh.raycast = () => {};
  return meshes;
}

export function isPanoramaBackdrop(marker) {
  // An SVG surface sits above the canvas and would cover the new lot layer.
  return classes(marker).includes('psv-marker--render-surface');
}

/** Owned by the viewer session. Orbit renders a separate scene in the same canvas. */
export function createPanoramaLotLayer(viewer, { lite }) {
  const group = new THREE.Group();
  const focus = new Map();
  let prevTexture = null;
  let prevBackdrop = [];
  let backdropMeshes = [];
  let lotMeshes = [];
  viewer.renderer.addObject(group);

  function disposeMeshes(meshes) {
    group.remove(...meshes);
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }

  return {
    setMarkers(lots, backdrop) {
      // The backdrop is stable across filtering and has its own batches.
      const texture = viewer.state.textureData;
      if (prevTexture !== texture || prevBackdrop.length !== backdrop.length
        || prevBackdrop.some((marker, i) => marker !== backdrop[i])) {
        disposeMeshes(backdropMeshes);
        backdropMeshes = buildMeshes(viewer, backdrop, focus, { backdrop: true, lite });
        for (const mesh of backdropMeshes) group.add(mesh);
        prevBackdrop = backdrop;
        prevTexture = texture;
      }
      disposeMeshes(lotMeshes);
      focus.clear();
      lotMeshes = buildMeshes(viewer, lots, focus, { backdrop: false, lite });
      for (const mesh of lotMeshes) group.add(mesh);
      viewer.needsUpdate();
    },
    getFocus: (id) => focus.get(id),
    setVisible(visible) {
      group.visible = visible;
      viewer.needsUpdate();
    },
    destroy() {
      disposeMeshes(lotMeshes);
      disposeMeshes(backdropMeshes);
      viewer.renderer.removeObject(group);
    },
  };
}
