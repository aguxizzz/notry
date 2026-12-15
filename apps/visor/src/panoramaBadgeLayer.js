// Draws panorama lot badges in one instanced batch inside PSV's Three scene.
// Each badge uses a capsule and one textured quad per character, and shrinks
// (then fades out) when its lot gets too small on screen, e.g. zoomed out.
import * as THREE from 'three';
import { BADGE_FONT_FAMILY, BADGE_FONT_SIZE } from './annotations.js';
import { buildGlyphAtlas, GLYPH_PX } from './map3d/glyphAtlas.js';

// How much of the lot the chip may cover: a bit under its width, and a bit
// over its height (lots seen from above are flattened, chips would vanish early).
const ROOM_FILL = [0.9, 1.1];
// Chips shrink down to MIN_SCALE; between that and HIDE_SCALE they fade out.
const MIN_SCALE = 0.5;
const HIDE_SCALE = 0.4;
const glsl = (n) => n.toFixed(3);

/**
 * Same shrink rule as the vertex shader, for the HTML copies of the chips that
 * the orbit draws (they must match the panorama when the flight starts and ends).
 * @param {[number, number]} roomPx lot width/height at the chip, in screen pixels
 * @param {[number, number]} chipPx full capsule size, in CSS pixels
 * @returns {{ scale: number, fade: number }} fade is 1 visible, 0 hidden
 */
export function badgeShrink(roomPx, chipPx) {
  const wanted = Math.min(
    (roomPx[0] * ROOM_FILL[0]) / chipPx[0],
    (roomPx[1] * ROOM_FILL[1]) / chipPx[1],
    1,
  );
  return {
    scale: Math.max(wanted, MIN_SCALE),
    fade: THREE.MathUtils.smoothstep(wanted, HIDE_SCALE, MIN_SCALE),
  };
}

// The scale math below is badgeShrink in GLSL: change both together.
const VERTEX = /* glsl */ `
  uniform vec2 uViewport;
  attribute vec3 iCenter;
  attribute vec4 iRect;
  attribute vec4 iAtlas;
  attribute vec4 iFill;
  attribute vec4 iStroke;
  attribute vec3 iShape;
  attribute float iOpacity;
  attribute vec4 iRoom; // Lot room at the badge (radians), full capsule size (CSS px).
  varying vec2 vAtlas;
  varying vec2 vPoint;
  varying vec2 vHalfSize;
  varying vec4 vFill;
  varying vec4 vStroke;
  varying vec3 vShape;
  varying float vOpacity;

  void main() {
    vec4 clip = projectionMatrix * modelViewMatrix * vec4(iCenter, 1.0);
    // projectionMatrix[1][1] is 1/tan(vFov/2): screen pixels per radian near the centre.
    float pxPerRad = projectionMatrix[1][1] * uViewport.y * 0.5;
    vec2 fit = iRoom.xy * pxPerRad * vec2(${glsl(ROOM_FILL[0])}, ${glsl(ROOM_FILL[1])}) / iRoom.zw;
    float wanted = min(min(fit.x, fit.y), 1.0);
    float scale = max(wanted, ${glsl(MIN_SCALE)});
    // Convert CSS pixels to clip space after projecting the anchor.
    clip.xy += (iRect.xy + position.xy * iRect.zw) * scale * (2.0 / uViewport) * clip.w;
    gl_Position = clip;
    vAtlas = mix(iAtlas.xy, iAtlas.zw, uv);
    vPoint = position.xy * iRect.zw * scale;
    vHalfSize = iRect.zw * 0.5 * scale;
    vFill = iFill;
    vStroke = iStroke;
    // Inset and stroke width are pixels too; z is a flag.
    vShape = vec3(iShape.xy * scale, iShape.z);
    vOpacity = iOpacity * smoothstep(${glsl(HIDE_SCALE)}, ${glsl(MIN_SCALE)}, wanted);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uAtlas;
  varying vec2 vAtlas;
  varying vec2 vPoint;
  varying vec2 vHalfSize;
  varying vec4 vFill;
  varying vec4 vStroke;
  varying vec3 vShape;
  varying float vOpacity;

  void main() {
    if (vOpacity == 0.0) discard;
    vec2 coverage;
    if (vShape.x < 0.0) {
      // The atlas stores the glyph in green and its outline in red.
      coverage = texture2D(uAtlas, vAtlas).gr;
    } else {
      float radius = vHalfSize.y - vShape.x;
      vec2 point = vec2(max(abs(vPoint.x) - (vHalfSize.x - vHalfSize.y), 0.0), vPoint.y);
      float edge = length(point) - radius;
      float aa = max(fwidth(edge) * 0.5, 0.01);
      float fill = 1.0 - smoothstep(-aa, aa, edge);
      float strokeDistance = vShape.z > 0.0 ? edge + vShape.y * 0.5 : edge;
      float stroke = 1.0 - smoothstep(-aa, aa, abs(strokeDistance) - vShape.y * 0.5);
      coverage = vec2(fill, stroke);
    }
    vec2 alpha = coverage * vec2(vFill.a, vStroke.a);
    // SVG puts the capsule stroke over its fill and the glyph over its halo.
    if (vShape.x < 0.0) alpha.y *= 1.0 - alpha.x;
    else alpha.x *= 1.0 - alpha.y;
    float total = alpha.x + alpha.y;
    if (total * vOpacity < 0.003) discard;
    gl_FragColor = vec4((vFill.rgb * alpha.x + vStroke.rgb * alpha.y) / total, total * vOpacity);
    #include <colorspace_fragment>
  }
`;

export const isPanoramaBadge = (marker) => Boolean(marker.data?.lotBadge);

function sameLayout(previous, next) {
  return previous.length === next.length && previous.every((marker, i) => (
    marker.id === next[i].id && marker.position === next[i].position && marker.data === next[i].data
  ));
}

/** Build a quad shared by all instances, with one contiguous range per badge. */
function buildBatch(viewer, markers) {
  const chars = [...new Set(markers.flatMap((marker) => [...marker.data.lotBadge.text]))];
  const { texture, glyphs, pad, cellH } = buildGlyphAtlas(chars, { family: BADGE_FONT_FAMILY });
  const quad = new THREE.PlaneGeometry();
  const geometry = new THREE.InstancedBufferGeometry().copy(quad);
  quad.dispose();
  const centers = [];
  const rects = [];
  const uvRects = [];
  const fills = [];
  const strokes = [];
  const shapes = [];
  const rooms = [];
  const toVector = (textureX, textureY) => viewer.dataHelper.sphericalCoordsToVector3(
    viewer.dataHelper.textureCoordsToSphericalCoords({ textureX, textureY }),
  );
  const ranges = markers.map((marker) => {
    const start = centers.length / 3;
    const { textureX, textureY } = marker.position;
    if (!Number.isFinite(textureX) || !Number.isFinite(textureY)) return [start, start];
    const center = toVector(textureX, textureY);
    const { text, textColor, shape, height, width, ghost, room } = marker.data.lotBadge;
    const px = marker.size.height / height;
    const textScale = BADGE_FONT_SIZE * px / GLYPH_PX;
    // Texture pixels to an angle, so the shader can compare it with the zoom.
    // Without room (shouldn't happen) the chip never shrinks.
    const roomAngle = room ? [
      toVector(textureX - room.w / 2, textureY).angleTo(toVector(textureX + room.w / 2, textureY)),
      toVector(textureX, textureY - room.h / 2).angleTo(toVector(textureX, textureY + room.h / 2)),
    ] : [Math.PI, Math.PI];
    const badgeRoom = [...roomAngle, width * px, height * px];

    const add = (rect, uv, fill, stroke, params) => {
      centers.push(center.x, center.y, center.z);
      rects.push(...rect);
      uvRects.push(...uv);
      fills.push(...fill);
      strokes.push(...stroke);
      shapes.push(...params);
      rooms.push(...badgeRoom);
    };
    // Leave one CSS pixel of room around the capsule for antialiasing.
    add([0, 0, width * px + 2, height * px + 2], [0, 0, 0, 0],
      [...new THREE.Color(shape.fill).toArray(), shape.fillAlpha],
      [...new THREE.Color(shape.stroke).toArray(), shape.strokeAlpha],
      [shape.inset * px + 1, shape.strokeWidth * px, Number(Boolean(shape.innerStroke))]);
    const letters = [...text].map((ch) => glyphs.get(ch));
    const ink = [...new THREE.Color(textColor).toArray(), 1];
    const halo = [0, 0, 0, ghost ? 0.6 : 0];
    let x = -letters.reduce((width, glyph) => width + glyph.adv, 0) / 2;
    for (const glyph of letters) {
      add([(x - pad + glyph.w / 2) * textScale, -px, glyph.w * textScale, cellH * textScale],
        [glyph.u0, glyph.v0, glyph.u1, glyph.v1], ink, halo, [-1, 0, 0]);
      x += glyph.adv;
    }
    return [start, centers.length / 3];
  });
  geometry.instanceCount = centers.length / 3;
  geometry.setAttribute('iCenter', new THREE.InstancedBufferAttribute(new Float32Array(centers), 3));
  geometry.setAttribute('iRect', new THREE.InstancedBufferAttribute(new Float32Array(rects), 4));
  geometry.setAttribute('iAtlas', new THREE.InstancedBufferAttribute(new Float32Array(uvRects), 4));
  geometry.setAttribute('iFill', new THREE.InstancedBufferAttribute(new Float32Array(fills), 4));
  geometry.setAttribute('iStroke', new THREE.InstancedBufferAttribute(new Float32Array(strokes), 4));
  geometry.setAttribute('iShape', new THREE.InstancedBufferAttribute(new Float32Array(shapes), 3));
  geometry.setAttribute('iRoom', new THREE.InstancedBufferAttribute(new Float32Array(rooms), 4));
  const opacity = new THREE.InstancedBufferAttribute(new Float32Array(geometry.instanceCount), 1);
  opacity.setUsage(THREE.DynamicDrawUsage).onUpload(() => opacity.clearUpdateRanges());
  geometry.setAttribute('iOpacity', opacity);
  const viewport = new THREE.Vector2();
  const material = new THREE.ShaderMaterial({
    uniforms: { uAtlas: { value: texture }, uViewport: { value: viewport } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 5; // Above lot outlines, below PSV's HTML markers.
  // The shared quad is at the origin. Its instance anchors are on the sphere.
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.onBeforeRender = () => {
    const { width, height } = viewer.state.size;
    viewport.set(Math.max(width, 1), Math.max(height, 1));
  };
  return { mesh, texture, ranges, opacity };
}

/** The lot group owns loading visibility; the orbit draws a separate scene. */
export function createPanoramaBadgeLayer(viewer, group) {
  let previous = [];
  let batch = null;
  function destroy() {
    if (!batch) return;
    group.remove(batch.mesh);
    batch.mesh.geometry.dispose();
    batch.mesh.material.dispose();
    batch.texture.dispose();
    batch = null;
  }
  return {
    setMarkers(markers, textureChanged) {
      const rebuild = textureChanged || !sameLayout(previous, markers);
      if (rebuild) {
        destroy();
        if (markers.length) {
          batch = buildBatch(viewer, markers);
          group.add(batch.mesh);
        }
      }
      markers.forEach((marker, i) => {
        if (!rebuild && marker === previous[i]) return;
        const [start, end] = batch.ranges[i];
        const opacity = marker.visible === false ? 0 : (marker.style?.opacity ?? 1);
        if (start === end || batch.opacity.getX(start) === Math.fround(opacity)) return;
        // Filters only touch the opacity of the affected instances.
        batch.opacity.array.fill(opacity, start, end);
        batch.opacity.addUpdateRange(start, end - start);
        batch.opacity.needsUpdate = true;
      });
      previous = markers;
    },
    destroy,
  };
}
