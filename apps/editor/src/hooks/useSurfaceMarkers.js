// Draws the calibrated plan as a read-only background behind the panorama lots.
// The public viewer and editor use the same colors for streets and blocks.
import { useEffect } from 'react';
import { SURFACE_COLORS } from '../../../visor/src/renderSurfaces.js';
import { GEO_SURFACE_STYLE } from '../utils/geoSurfaces';
import { projectedSurfaceId } from '../utils/markerIds';

const APPEARANCE_LAYERS = { manzana: 'manzanas', calle: 'calles' };

export function useSurfaceMarkers({ markersPluginRef, isReady, projectedSurfaces, appearance }) {
  // The calibration viewer passes neither appearance nor surfaces: it draws no plan underneath.
  const { layersVisible, colorMode, manzanaOpacity } = appearance ?? {};

  useEffect(() => {
    const plugin = markersPluginRef.current;
    if (!plugin || !isReady || !projectedSurfaces?.length || !layersVisible) return;

    const colors = SURFACE_COLORS[colorMode] ?? SURFACE_COLORS.light;
    const ids = [];
    // Prepending to PSV's shared SVG keeps the surfaces behind the lots.
    // Insert blocks last so roads and the other fills are drawn above them.
    const ordered = [...projectedSurfaces].sort((a, b) => (
      Number(a.kind === 'manzana') - Number(b.kind === 'manzana')
    ));
    ordered.forEach(({ kind, ring, holes, color }, i) => {
      const layer = APPEARANCE_LAYERS[kind];
      if (layer && !layersVisible[layer]) return;
      const id = projectedSurfaceId(i);
      const style = GEO_SURFACE_STYLE[kind];
      plugin.addMarker({
        id,
        // A single SVG path keeps the holes empty, even across the frame edge.
        polygonPixels: [ring, ...holes],
        svgStyle: {
          fill: colors[kind] ?? color ?? style.fill,
          fillOpacity: kind === 'manzana' ? manzanaOpacity : layer ? 1 : style.fillOpacity,
          fillRule: 'evenodd',
          stroke: layer ? 'none' : style.line,
          strokeLinejoin: 'round',
        },
        style: { pointerEvents: 'none' },
        hideList: true,
      });
      const element = plugin.getMarker(id).domElement;
      element?.parentNode?.prepend(element);
      ids.push(id);
    });

    return () => {
      ids.forEach(id => {
        try { plugin.removeMarker(id); } catch { /* The viewer may already be destroyed. */ }
      });
    };
  }, [markersPluginRef, isReady, projectedSurfaces, layersVisible, colorMode, manzanaOpacity]);
}
