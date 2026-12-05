// Draws the panorama's lot fills, normalized borders and badges in PSV's scene.
// Keep projected geometry and focus targets stable while marker paint changes.
import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { createPanoramaBadgeLayer } from './panoramaBadgeLayer.js';

// PSV's camera is inside the sphere. Subdivide long arcs so large polygons
// stay near the shell, including when the camera looks across the horizon.
const RADIUS = 10;
const MIN_EDGE_DOT = Math.cos(THREE.MathUtils.degToRad(10));
const OVERLAY = { transparent: true, depthTest: false, depthWrite: false };
const BORDER_ID_SEPARATOR = '__border__';
const classes = (marker) => marker.className?.split(/\s+/) ?? [];
// Only lot fills and borders share this class. Badges use their own batch.
export const isPanoramaLotShape = (marker) => classes(marker).includes('psv-marker--lot');

/** Put consecutive vertices on the same side of the panorama seam for Earcut. */
function unwrapRing(points, width) {
  let previous = points[0][0];
  return points.map(([x, y]) => {
    previous = x + Math.round((previous - x) / width) * width;
    return new THREE.Vector2(previous, y);
  });
}

/** Cache pixel bounds so most lots can be skipped before testing their edges. */
function buildPickArea(ring, width) {
  const xs = ring.map(({ x }) => x);
  const ys = ring.map(({ y }) => y);
  return { ring, width, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

function containsPixel(area, x, y) {
  const { ring, width, left, right, top, bottom } = area;
  if (y < top || y > bottom) return false;
  // Match the copy of the pixel closest to the unwrapped ring at the seam.
  if (width) x += Math.round(((left + right) / 2 - x) / width) * width;
  if (x < left || x > right) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j];
    const b = ring[i];
    // Count each crossing once, even when the scanline passes through a vertex.
    if ((a.y > y) !== (b.y > y) && x < a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y)) inside = !inside;
  }
  return inside;
}

function midpoint(a, b) {
  // A point on the great-circle arc projects onto the same screen line as PSV.
  return a.clone().add(b).normalize();
}

/** Split the longest edge first. Neighbors bisect shared edges the same way. */
function appendTriangle(a, b, c, positions) {
  const ab = a.dot(b);
  const bc = b.dot(c);
  const ca = c.dot(a);
  const shortestDot = Math.min(ab, bc, ca);
  if (shortestDot >= MIN_EDGE_DOT) {
    for (const p of [a, b, c]) {
      positions.push(p.x * RADIUS, p.y * RADIUS, p.z * RADIUS);
    }
    return;
  }
  if (shortestDot < ab) {
    if (shortestDot === bc) return appendTriangle(b, c, a, positions);
    return appendTriangle(c, a, b, positions);
  }
  const mid = midpoint(a, b);
  if (!mid.lengthSq()) return; // Antipodal points have no unique connecting arc.
  appendTriangle(a, mid, c, positions);
  appendTriangle(mid, b, c, positions);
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

/** Keep Three's screen-space line projection and give each segment its own paint. */
function createStrokeMaterial() {
  const material = new LineMaterial(OVERLAY);
  // LineMaterial uses uniform color, opacity and width. Per-segment attributes
  // let filtered and highlighted borders stay in one draw call as paint changes.
  material.vertexShader = material.vertexShader
    .replace('uniform float linewidth;', 'attribute float instanceWidth;\n#define linewidth instanceWidth\nattribute vec4 instancePaint;\nvarying vec4 vPaint;')
    .replace('void main() {', 'void main() {\nvPaint = instancePaint;');
  material.fragmentShader = material.fragmentShader
    .replace('uniform vec3 diffuse;', 'varying vec4 vPaint;')
    .replace('float alpha = opacity;', 'float alpha = vPaint.a;')
    .replace('vec4 diffuseColor = vec4( diffuse, alpha );', 'vec4 diffuseColor = vPaint;');
  return material;
}

function dynamicPaint(attribute) {
  // Three uploads the full buffer once. Clear pending ranges after that upload, too.
  return attribute.setUsage(THREE.DynamicDrawUsage).onUpload(() => attribute.clearUpdateRanges());
}

/** Project shapes once and index the paint ranges belonging to each lot. */
function buildBatch(viewer, markers, { backdrop, lite }) {
  const { dataHelper } = viewer;
  const pano = viewer.state.textureData.panoData;
  const fillPositions = [];
  const strokePositions = [];
  const focus = new Map();
  const byLot = new Map();
  const pickEntries = [];
  const entries = markers.map((marker) => {
    const points = marker.polygonPixels ?? marker.polylinePixels;
    if (!points?.length || points.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y))) return null;

    // PSV accounts for cropped textures and panorama pose before projecting.
    const angles = points.map(([textureX, textureY]) => dataHelper.textureCoordsToSphericalCoords({ textureX, textureY }));
    const directions = angles.map((position) => dataHelper.sphericalCoordsToVector3(position).normalize());
    const fillStart = fillPositions.length / 3;
    const strokeStart = strokePositions.length / 6;

    let pickArea;
    if (marker.polygonPixels) {
      if (!backdrop) {
        // The camera fallback uses the same spherical center and outline as PSV.
        const center = directions.reduce((sum, p) => sum.add(p), new THREE.Vector3());
        focus.set(marker.id, {
          id: marker.id, // Match the marker shape expected by selection and camera.
          definition: [angles.map(({ yaw, pitch }) => [yaw, pitch])],
          state: { position: dataHelper.vector3ToSphericalCoords(center.normalize()) },
        });
      }
      // Even transparent fills need triangles for filters and highlights.
      const wrapWidth = pano.croppedWidth === pano.fullWidth ? pano.fullWidth : 0;
      const ring = wrapWidth
        ? unwrapRing(points, wrapWidth)
        : points.map(([x, y]) => new THREE.Vector2(x, y));
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring, [])) {
        appendTriangle(directions[a], directions[b], directions[c], fillPositions);
      }
      if (!backdrop && fillPositions.length / 3 > fillStart) pickArea = buildPickArea(ring, wrapWidth);
    }

    // Lot borders come from the normalized chains, with shared edges drawn once.
    const stroke = marker.svgStyle?.stroke;
    if (marker.polylinePixels || (backdrop && stroke && stroke !== 'none')) {
      for (let i = 1; i < directions.length; i += 1) appendSegment(directions[i - 1], directions[i], strokePositions);
      if (marker.polygonPixels) appendSegment(directions.at(-1), directions[0], strokePositions);
    }

    const entry = {
      fillStart, fillEnd: fillPositions.length / 3,
      strokeStart, strokeEnd: strokePositions.length / 6,
    };
    if (!backdrop) {
      const markerId = String(marker.id);
      const borderIndex = markerId.lastIndexOf(BORDER_ID_SEPARATOR);
      entry.lotId = marker.polylinePixels && borderIndex !== -1 ? markerId.slice(0, borderIndex) : markerId;
      if (!byLot.has(entry.lotId)) byLot.set(entry.lotId, []);
      byLot.get(entry.lotId).push(entry);
      if (pickArea) pickEntries.push({ entry, area: pickArea });
    }
    return entry;
  });

  // Keep the existing layer order: backdrop, lots, then badges and POIs.
  const order = backdrop ? 1 : 3;
  const meshes = [];
  let fillMesh;
  let visibleFills = 0;
  let fillPaint;
  let strokePaint;
  let strokeWidth;
  if (fillPositions.length) {
    const geometry = new THREE.BufferGeometry();
    fillPaint = dynamicPaint(new THREE.BufferAttribute(new Float32Array(fillPositions.length / 3 * 4), 4));
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(fillPositions, 3));
    geometry.setAttribute('color', fillPaint);
    fillMesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      ...OVERLAY, vertexColors: true, side: THREE.DoubleSide, forceSinglePass: true,
    }));
    fillMesh.renderOrder = order;
    meshes.push(fillMesh);
  }
  if (strokePositions.length) {
    const count = strokePositions.length / 6;
    strokePaint = dynamicPaint(new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4));
    strokeWidth = dynamicPaint(new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
    const geometry = new LineSegmentsGeometry().setPositions(strokePositions);
    geometry.setAttribute('instancePaint', strokePaint);
    geometry.setAttribute('instanceWidth', strokeWidth);
    const lines = new LineSegments2(geometry, createStrokeMaterial());
    // Screen-space line width can extend outside the geometry's world bounds.
    lines.frustumCulled = false;
    lines.renderOrder = order + 1;
    meshes.push(lines);
  }
  // PSV's click raycaster should still hit the panorama and its own objects.
  for (const mesh of meshes) mesh.raycast = () => {};

  function paintEntry(entry, hovered, selected, accent) {
    const marker = entry.marker;
    const paint = marker.svgStyle ?? {};
    const classNames = classes(marker);
    const recommended = classNames.includes('psv-marker--lot-recommended');
    const dimmed = classNames.includes('psv-marker--lot-dimmed');
    const isSelected = entry.lotId != null && entry.lotId === selected;
    const isHovered = entry.lotId != null && entry.lotId === hovered;
    const visible = marker.visible !== false;

    if (entry.fillEnd > entry.fillStart) {
      const hoverFill = recommended ? 'rgba(197,160,89,0.58)' : 'rgba(255,255,255,0.3)';
      const highlightedFill = isHovered ? hoverFill : paint.fill;
      const fill = isSelected ? accent : highlightedFill;
      const opacity = visible ? (isSelected ? 0.3 : paint.fillOpacity ?? 1) : 0;
      const painted = writePaint(fillPaint, entry.fillStart, entry.fillEnd, entry.fill, fill, opacity);
      // Default lots are transparent. Skip the entire fill draw until one needs paint.
      visibleFills += Number(painted.alpha > 0) - Number(entry.fill?.alpha > 0);
      fillMesh.visible = visibleFills > 0;
      entry.fill = painted;
    }
    if (entry.strokeEnd > entry.strokeStart) {
      // Low-end devices use a gold stroke in place of the SVG glow.
      const goldStroke = recommended && lite && !dimmed;
      const hoverStroke = isHovered ? '#fff' : paint.stroke;
      const highlightedStroke = goldStroke ? 'rgba(197,160,89,0.95)' : hoverStroke;
      const stroke = isSelected ? accent : highlightedStroke;
      entry.stroke = writePaint(strokePaint, entry.strokeStart, entry.strokeEnd, entry.stroke, stroke, visible ? 1 : 0);
      const width = Number(paint.strokeWidth ?? 1);
      if (width !== entry.width) {
        strokeWidth.array.fill(width, entry.strokeStart, entry.strokeEnd);
        strokeWidth.addUpdateRange(entry.strokeStart, entry.strokeEnd - entry.strokeStart);
        strokeWidth.needsUpdate = true;
        entry.width = width;
      }
    }
  }

  return { meshes, focus, byLot, entries, pickEntries, paintEntry };
}

/** Send only the changed portion of the paint buffer back to the GPU. */
function writePaint(attribute, start, end, previous, color, opacity) {
  if (previous?.color === color && previous?.opacity === opacity) return previous;
  const rgba = readPaint(color, opacity);
  for (let i = start * 4; i < end * 4; i += 4) attribute.array.set(rgba, i);
  attribute.addUpdateRange(start * 4, (end - start) * 4);
  attribute.needsUpdate = true;
  return { color, opacity, alpha: rgba[3] };
}

/** Styled marker copies retain the original coordinate arrays. */
function sameGeometry(previous, next) {
  return previous.length === next.length && previous.every((marker, i) => (
    marker.id === next[i].id
    && marker.polygonPixels === next[i].polygonPixels
    && marker.polylinePixels === next[i].polylinePixels
  ));
}

export function isPanoramaBackdrop(marker) {
  // An SVG surface sits above the canvas and would cover the new lot layer.
  return classes(marker).includes('psv-marker--render-surface');
}

/** Owned by the viewer session. Orbit renders a separate scene in the same canvas. */
export function createPanoramaLotLayer(viewer, { lite }) {
  const group = new THREE.Group();
  const badgeLayer = createPanoramaBadgeLayer(viewer, group);
  let prevTexture = null;
  let prevBackdrop = [];
  let prevLots = [];
  let backdropMeshes = [];
  let lotBatch = null;
  let hovered = null;
  let pointerHovered = null;
  let selected = null;
  let selectedAccent = '#c5a059';
  viewer.renderer.addObject(group);

  function disposeMeshes(meshes) {
    group.remove(...meshes);
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }

  // Highlight only the previous and next lot, including their border chains.
  function repaintLots(previous, next) {
    for (const id of new Set([previous, next])) {
      for (const entry of lotBatch?.byLot.get(id) ?? []) {
        lotBatch.paintEntry(entry, pointerHovered ?? hovered, selected, selectedAccent);
      }
    }
    viewer.needsUpdate();
  }

  function setPointerHovered(id) {
    if (id === pointerHovered) return;
    const previous = pointerHovered ?? hovered;
    pointerHovered = id;
    viewer.container.classList.toggle('psv-webgl-lot-hover', id != null);
    repaintLots(previous, pointerHovered ?? hovered);
  }

  // The batch and the pixel conversion must use the same panorama texture.
  const canPick = () => group.visible && Boolean(lotBatch) && prevTexture === viewer.state.textureData;

  return {
    setMarkers(lots, backdrop, badges = []) {
      // Texture changes invalidate PSV's pixel projection, even for identical coordinates.
      const texture = viewer.state.textureData;
      const textureChanged = prevTexture !== texture;
      if (textureChanged || prevBackdrop.length !== backdrop.length
        || prevBackdrop.some((marker, i) => marker !== backdrop[i])) {
        disposeMeshes(backdropMeshes);
        const batch = buildBatch(viewer, backdrop, { backdrop: true, lite });
        batch.entries.forEach((entry, i) => {
          if (!entry) return;
          entry.marker = backdrop[i];
          batch.paintEntry(entry);
        });
        backdropMeshes = batch.meshes;
        for (const mesh of backdropMeshes) group.add(mesh);
        prevBackdrop = backdrop;
      }
      if (!lotBatch || textureChanged || !sameGeometry(prevLots, lots)) {
        setPointerHovered(null);
        if (lotBatch) disposeMeshes(lotBatch.meshes);
        lotBatch = buildBatch(viewer, lots, { backdrop: false, lite });
        for (const mesh of lotBatch.meshes) group.add(mesh);
      }
      lotBatch.entries.forEach((entry, i) => {
        if (!entry || entry.marker === lots[i]) return;
        entry.marker = lots[i];
        lotBatch.paintEntry(entry, pointerHovered ?? hovered, selected, selectedAccent);
      });
      if (pointerHovered != null && !lotBatch.byLot.get(pointerHovered)?.some(
        ({ marker }) => marker.polygonPixels && marker.visible !== false,
      )) setPointerHovered(null);
      badgeLayer.setMarkers(badges, textureChanged);
      prevLots = lots;
      prevTexture = texture;
      viewer.needsUpdate();
    },
    getFocus: (id) => lotBatch?.focus.get(id),
    canPick,
    pick({ textureX, textureY }) {
      if (!canPick() || !Number.isFinite(textureX) || !Number.isFinite(textureY)) return null;
      // Later fills cover earlier ones in both the SVG and WebGL paths.
      for (let i = lotBatch.pickEntries.length - 1; i >= 0; i -= 1) {
        const { entry, area } = lotBatch.pickEntries[i];
        if (entry.marker.visible !== false && containsPixel(area, textureX, textureY)) {
          return lotBatch.focus.get(entry.lotId);
        }
      }
      return null;
    },
    setPointerHovered,
    setHovered(id) {
      if (id === hovered) return;
      const previous = hovered;
      hovered = id;
      // The list keeps its highlight when the pointer leaves the panorama.
      if (pointerHovered == null) repaintLots(previous, id);
    },
    setSelected(id, accent = '#c5a059') {
      if (id === selected && accent === selectedAccent) return;
      const previous = selected;
      selected = id;
      selectedAccent = accent;
      repaintLots(previous, id);
    },
    setVisible(visible) {
      if (group.visible === visible) return;
      group.visible = visible;
      if (!visible) setPointerHovered(null);
      viewer.needsUpdate();
    },
    destroy() {
      setPointerHovered(null);
      badgeLayer.destroy();
      if (lotBatch) disposeMeshes(lotBatch.meshes);
      disposeMeshes(backdropMeshes);
      viewer.renderer.removeObject(group);
    },
  };
}
