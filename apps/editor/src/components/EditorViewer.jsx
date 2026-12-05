import { useEffect, useRef, useState } from 'react';
import { Viewer, EquirectangularAdapter } from '@photo-sphere-viewer/core';
import { MarkersPlugin } from '@photo-sphere-viewer/markers-plugin';
import { annotationsToMarkers, markerHighlightUpdates } from '../utils/annotations';
import { isSurfaceMarker } from '../utils/markerIds';
import { useLatest } from '../hooks/useLatest';
import { midpointFnFor } from '../hooks/useDisplayAnnotations';
import { usePanoramaPointer } from '../hooks/usePanoramaPointer';
import { useSurfaceMarkers } from '../hooks/useSurfaceMarkers';
import { installPolygonClipping } from '../utils/polygonClipping';
// Use the same loading indicator as the project's entry screens.
import Loader from '../../../visor/src/components/Loader.jsx';
import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/markers-plugin/index.css';

let viewerInstanceCount = 0;

/**
 * Panorama 360 del editor (Photo Sphere Viewer). Pinta las anotaciones de la
 * vista panorama y reenvía clicks y selecciones a App. Las
 * interacciones de arrastre viven en usePanoramaPointer y las superficies del
 * plano en useSurfaceMarkers.
 */
export default function EditorViewer({
  panoramaUrl,
  annotations,
  highlightedId,
  activeTool,
  onClick,
  onMarkerSelect,
  onPolygonUpdate,
  onMarkerDragEnd,
  onMarkerDrag,
  getPositionRef,
  onViewerReadyChange,
  onPanoramaDimensions,
  appearance,
  projectedSurfaces,
}) {
  const containerRef = useRef(null);
  const viewerRef = useRef(null);
  const markersPluginRef = useRef(null);
  const annotationMarkerIdsRef = useRef([]);
  const [isReady, setIsReady] = useState(false);
  const [panoramaDims, setPanoramaDims] = useState(null);

  // Los listeners de PSV y de window se registran una sola vez: leen siempre
  // la última versión de props y callbacks desde acá.
  const latest = useLatest({
    activeTool,
    onClick, onMarkerSelect, onPolygonUpdate, onMarkerDragEnd, onMarkerDrag, onPanoramaDimensions,
    // Mismo cálculo que useDisplayAnnotations, para que los handles que se
    // mueven en vivo al arrastrar caigan donde después los pinta React.
    midpointOf: midpointFnFor('panorama', panoramaDims),
  });

  // The panorama's real pixel size is the authoritative source for
  // texture-pixel <-> spherical conversions (see spherical.js) — more
  // reliable than backend-reported width/height, which may be stale, absent,
  // or (for a re-encoded/resized asset) simply wrong.
  useEffect(() => {
    if (!panoramaUrl) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled || !img.naturalWidth || !img.naturalHeight) return;
      const dims = { width: img.naturalWidth, height: img.naturalHeight };
      setPanoramaDims(dims);
      latest.current.onPanoramaDimensions?.(dims);
    };
    img.src = panoramaUrl;
    return () => { cancelled = true; };
  }, [panoramaUrl, latest]);

  // Init viewer
  useEffect(() => {
    if (!containerRef.current) return;

    setIsReady(false);
    const initialMarkers = annotations ? annotationsToMarkers(annotations) : [];
    annotationMarkerIdsRef.current = initialMarkers.map(m => m.id);
    const pluginConfig = MarkersPlugin.withConfig({
      markers: initialMarkers,
      // Background surfaces must behave like a click on the panorama.
      clickEventOnMarker: true,
    });

    // three's FileLoader (used by PSV) dedupes in-flight requests by URL. With the
    // StrictMode double-mount, the throwaway viewer's request gets aborted on
    // destroy and the real viewer, piggybacking on it, receives that abort and
    // sits at 0% forever. A unique fragment gives each viewer its own request
    // (it is never sent to the server and doesn't affect the HTTP cache).
    viewerRef.current = new Viewer({
      container: containerRef.current,
      panorama: `${panoramaUrl}#psv${++viewerInstanceCount}`,
      adapter: EquirectangularAdapter,
      plugins: [pluginConfig],
      navbar: false,
      defaultZoomLvl: 50,
      minFov: 5,
      mousewheel: true,
      mousemove: true,
    });

    markersPluginRef.current = viewerRef.current.getPlugin(MarkersPlugin);
    // Huge lots/surfaces lagged on zoom: PSV drew them off-screen at millions of px.
    installPolygonClipping(markersPluginRef.current);

    viewerRef.current.addEventListener('ready', () => {
      setIsReady(true);
      if (getPositionRef) getPositionRef.current = () => viewerRef.current?.getPosition() ?? null;
      onViewerReadyChange?.(true);
    });

    viewerRef.current.addEventListener('click', (e) => {
      // An annotation click already selects the marker; treating it as a
      // background click too would immediately clear that selection.
      if (e.data.marker && !isSurfaceMarker(e.data.marker.id)) return;
      latest.current.onClick?.(e.data.textureX, e.data.textureY);
    });

    markersPluginRef.current.addEventListener('select-marker', ({ marker }) => {
      if (isSurfaceMarker(marker.id)) return;
      latest.current.onMarkerSelect?.(marker.id);
    });

    return () => {
      if (getPositionRef) getPositionRef.current = null;
      onViewerReadyChange?.(false);
      viewerRef.current.destroy();
    };
  }, [panoramaUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  usePanoramaPointer({ containerRef, viewerRef, markersPluginRef, latest });

  // Sync annotations to markers. Se agregan/quitan con addMarker/removeMarker
  // (en vez de setMarkers, que reemplaza TODO el set del plugin) para no
  // pisar las superficies de manzana/calle que pinta useSurfaceMarkers.
  useEffect(() => {
    const plugin = markersPluginRef.current;
    if (!plugin || !annotations || !isReady) return;

    annotationMarkerIdsRef.current.forEach(id => {
      try { plugin.removeMarker(id); } catch { /* ya no existe */ }
    });
    annotationMarkerIdsRef.current = [];

    const markers = annotationsToMarkers(annotations);
    markers.forEach(m => plugin.addMarker(m));
    annotationMarkerIdsRef.current = markers.map(m => m.id);
  }, [annotations, isReady]);

  // Resaltado del elemento con el mouse encima en el panel de Contenido. Va
  // aparte del rearmado de arriba para no recrear todos los marcadores en
  // cada hover; corre después de ese efecto, así que siempre pisa el marcador
  // recién creado.
  useEffect(() => {
    const plugin = markersPluginRef.current;
    if (!plugin || !isReady || !highlightedId) return;
    if (!annotationMarkerIdsRef.current.includes(highlightedId)) return;
    const annotation = annotations.find(a => a.id === highlightedId);
    const [marker] = annotation ? annotationsToMarkers([annotation]) : [];
    if (!marker) return;
    const { on, off } = markerHighlightUpdates(marker);
    plugin.updateMarker(on);
    return () => {
      try { plugin.updateMarker(off); } catch { /* lo sacó el rearmado */ }
    };
  }, [highlightedId, annotations, isReady]);

  useSurfaceMarkers({ markersPluginRef, isReady, projectedSurfaces, appearance });

  // The crosshair marks tools that place something on the panorama.
  useEffect(() => {
    if (!viewerRef.current) return;
    viewerRef.current.container.style.cursor = activeTool === 'select' ? 'default' : 'crosshair';
  }, [panoramaUrl, activeTool]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      {/* Reemplaza al loader nativo de PSV (oculto en App.css) hasta el "ready". */}
      {!isReady && (
        <div className="loader-overlay">
          <Loader label="Cargando panorama…" />
        </div>
      )}
    </div>
  );
}
