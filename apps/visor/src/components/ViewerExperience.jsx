import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { PoiPanel } from './PoiPanel.jsx';
import { Compass } from './Compass.jsx';
import { LotPanel } from './LotPanel.jsx';
import { LotFloat } from './LotFloat.jsx';
import { StageSoonModal } from './LotUi.jsx';
import { MapControls, CompassTape, MapViewStrip } from './MapControls.jsx';
import { LoadingScreen } from './LoadingScreen.jsx';
import { OnboardingOverlay } from './OnboardingOverlay.jsx';
import { StageStatus } from './StageStatus.jsx';
import BlueprintViewer from './BlueprintViewer.jsx';
import { useViewer, useViewerHandles } from '../hooks/useViewer.js';
import { useViewerGroup, useProjectTheme, useLingering } from '../hooks/useViewerGroup.js';
import { useStageNavigation } from '../hooks/useStageNavigation.js';
import { useStageMarkers } from '../hooks/useStageMarkers.js';
import { useLotSelection, useDeepLinkLot } from '../hooks/useLotSelection.js';
import { useCameraControls } from '../hooks/useCameraControls.js';
import { usePanelLayout, getLotPanelInsets, expandPanel, togglePanelCollapsed } from '../hooks/usePanelLayout.js';
import { useRecommendedLots } from '../hooks/useRecommendedLots.js';
import { useOnboarding } from '../hooks/useOnboarding.js';
import { useCompass } from '../hooks/useCompass.js';
import { t } from '../i18n.js';
import { detectOrigin } from '../analytics.js';
import { IS_SHOWCASE, DEV_LOADING_GALLERY } from '../urlParams.js';
import './ViewerExperience.css';

const VISIT_ORIGIN = detectOrigin();

// Satellite/render on Three.js, in its own chunk: only downloaded when the
// buyer switches to one of those modes.
const MapViewer = lazy(() => import('./MapViewer.jsx'));

// Cuánto queda montada la pantalla de carga después de terminar, para que
// se disuelva sobre el visor (coincide con la transición de .is-done).
const LOADING_FADE_MS = 1000;

/**
 * Experiencia del visor: arma los hooks (datos, etapa, markers, selección,
 * cámara, layout) y decide qué vista y qué paneles se montan.
 */
export default function ViewerExperience({ initialViewMode, onFrameStatus } = {}) {
  const { group, loading, loadError, retry, earlyLogoUrl, earlyGallery } = useViewerGroup();
  const project = group?.project ?? null;
  useProjectTheme(project);

  const nav = useStageNavigation(group, initialViewMode);
  const { currentStage, viewMode } = nav;
  const visor = currentStage?.visor ?? null;

  const layout = usePanelLayout();
  const { recommendedIds, focusMode, toggleFocusMode } = useRecommendedLots();
  const [lotFilter, setLotFilter] = useState(null);
  const stage = useStageMarkers(visor, project, { recommendedIds, focusMode, lotFilter });

  const handles = useViewerHandles();
  const { containerRef, viewerRef } = handles;
  const selection = useLotSelection(handles, {
    annotationsById: stage.annotationsById,
    stageId: currentStage?.id,
    stageNameById: nav.stageNameById,
    viewMode,
  });
  const { closePanel, selectLotById, hoverLot, handleBlueprintSelect } = selection;

  const homePosition = useMemo(
    () => (visor?.homeYaw != null ? { yaw: visor.homeYaw, pitch: visor.homePitch ?? 0 } : null),
    [visor]
  );
  const northOffset = visor?.northOffset ?? null;
  const camera = useCameraControls(handles, { homePosition, northOffset });
  // Botones de cámara del mapa 3D (satélite/render); los expone MapViewer.
  const mapRef = useRef(null);
  // Todos los POIs de la etapa para el mapa 3D, también los que no están en el
  // plano (los de afuera del loteo). Memo: un array nuevo rearmaría la escena.
  const mapPois = useMemo(
    () => (visor?.annotations ?? []).filter((a) => a.type === 'poi'),
    [visor]
  );
  const isMap3d = viewMode === 'satellite' || viewMode === 'render';
  // POI al que apunta el mapa 3D sin tener la ficha abierta: elegirlo en
  // "Alrededores" (o tocar un pin) gira la cámara hacia él y muestra la línea
  // con su nombre; tocarlo de nuevo abre la ficha, que en escritorio tapa el
  // centro del mapa. Los lugares de afuera solo aparecen así.
  const [mapPoiFocus, setMapPoiFocus] = useState(null);
  const pickMapPoi = useCallback((ann) => {
    if (!ann) { setMapPoiFocus(null); return; } // la × de la etiqueta, Esc o un toque afuera de los lotes
    const id = ann.uuid || ann.id;
    if (id === mapPoiFocus) handleBlueprintSelect(ann);
    else setMapPoiFocus(id);
  }, [mapPoiFocus, handleBlueprintSelect]);
  // Tocar un lote en el mapa suelta el POI, así al cerrar la ficha la
  // cámara no vuelve a girar hacia él.
  const selectMapLot = useCallback((ann) => {
    setMapPoiFocus(null);
    handleBlueprintSelect(ann);
  }, [handleBlueprintSelect]);
  // Un lote abierto manda: el mapa deja de apuntar al POI.
  const mapPoiId = selection.selectedLotId ? null : (selection.selectedPoiId ?? mapPoiFocus);
  const { heading, onPositionChange } = useCompass();

  // Candidatas para una única precarga conservadora. useViewer descarta las
  // pesadas, las tiles y las conexiones con ahorro de datos.
  const preloadCandidates = useMemo(
    () => nav.stages.map((s) => ({
      url: s.visor?.panoramaUrl,
      byteSize: s.visor?.panorama?.byteSize ?? s.visor?.panoramaByteSize ?? null,
    })).filter((item) => item.url),
    [nav.stages]
  );

  const viewerData = useMemo(
    () => (viewMode !== 'panorama' || !visor
      ? null
      : {
          // La etapa es la identidad del contenido. La URL puede repetirse
          // entre etapas y no alcanza para decidir si hay que reemplazar
          // markers, posición o metadata.
          stageId: currentStage?.id ?? null,
          panoramaUrl: visor.panoramaUrl,
          markers: stage.markers,
          orbitLots: stage.orbitLots,
          orbitFocus: stage.orbitFocus,
          // La órbita y el panorama WebGL reciben las mismas manzanas y calles.
          surfaces: stage.surfaces,
          orbitPins: stage.orbitPins,
          requestNonce: nav.retryNonce,
        }),
    [viewMode, currentStage?.id, visor, stage.markers, stage.orbitLots, stage.orbitFocus, stage.surfaces, stage.orbitPins, nav.retryNonce]
  );

  useViewer(handles, viewerData, {
    preloadCandidates,
    homePosition,
    // Si la ficha abre sin órbita, el lote elegido se resalta en el panorama.
    selectedLotId: selection.selectedLotId,
    onMarkerSelect: selection.handleMarkerSelect,
    onMarkerUnselect: closePanel,
    onPositionChange,
    onStageReady: nav.onStageReady,
    onStageError: nav.onStageError,
    onStageProgress: nav.onStageProgress,
    onLotPick: selection.handleOrbitPick,
    getOrbitInsets: getLotPanelInsets,
  });

  const { goToStage: showStage, stages: allStages } = nav;
  // Nombre de la etapa no lanzada que tocaron; mientras no sea null se ve el aviso.
  const [soonStageName, setSoonStageName] = useState(null);
  const closeSoonNotice = useCallback(() => setSoonStageName(null), []);
  const goToStage = useCallback((stageId) => {
    // Etapa "Próximamente": no se entra (sus lotes no están a la venta), solo se avisa.
    // Todos los caminos pasan por acá: selector de escritorio, de celular y "Ir a la etapa" de un POI.
    const target = allStages.find((s) => s.id === stageId);
    if (target?.launched === false) {
      setSoonStageName(target.name);
      return;
    }
    // El resaltado de la fila pertenece a la etapa que se está dejando.
    hoverLot(null);
    closePanel();
    showStage(stageId);
  }, [allStages, hoverLot, closePanel, showStage]);

  // Desde la lista (o el link directo) la ficha tiene que quedar a la vista.
  const openLotFromList = useCallback((id) => {
    expandPanel();
    selectLotById(id);
  }, [selectLotById]);
  const openLotFromPanel = useCallback((id) => {
    hoverLot(null);
    openLotFromList(id);
  }, [hoverLot, openLotFromList]);

  const entryReady = nav.committedStageId !== null && nav.committedStageId === currentStage?.id;
  useDeepLinkLot({ ready: entryReady, annotations: stage.annotations, openLot: openLotFromList });

  // "Ver en <etapa>" de la ficha: cambia de etapa y abre ese lote cuando la etapa termina de cargar.
  // A una etapa sin lanzar no se entra (goToStage muestra el aviso), así que no queda nada pendiente.
  const pendingLotRef = useRef(null);
  const openLotInStage = useCallback((stageId, lotId) => {
    const target = allStages.find((s) => s.id === stageId);
    pendingLotRef.current = target?.launched === false ? null : { stageId, lotId };
    goToStage(stageId);
  }, [allStages, goToStage]);
  useEffect(() => {
    const pending = pendingLotRef.current;
    if (!pending || !entryReady || currentStage?.id !== pending.stageId) return;
    pendingLotRef.current = null;
    // Sin cleanup, como el link directo: los 400 ms dan tiempo a que la capa de lotes de la
    // etapa nueva esté lista, y el lote se abre aunque el efecto se vuelva a evaluar en el medio.
    setTimeout(() => openLotFromList(pending.lotId), 400);
  }, [entryReady, currentStage?.id, openLotFromList]);
  // El encuadre de grabación arranca libre de la bienvenida de primera visita.
  const onboarding = useOnboarding({ ready: !onFrameStatus && nav.committedStageId !== null, projectId: group?.projectId });

  const loadingActive = loading || !group || !visor || (nav.committedStageId === null && !nav.stageError);
  const showLoading = useLingering(loadingActive, LOADING_FADE_MS);
  const loadingGallery = DEV_LOADING_GALLERY ?? (group?.loadingGallery?.length ? group.loadingGallery : earlyGallery);

  // Misma key en las dos ramas de abajo: al pasar de "cargando datos" a
  // "cargando panorama" la galería sigue donde estaba en vez de reiniciarse.
  const loadingScreen = (onFrameStatus ? loadingActive : showLoading) && (
    <LoadingScreen
      key="loading-screen"
      logoUrl={project?.logo_primary ?? earlyLogoUrl}
      progress={nav.stageProgress}
      gallery={loadingGallery}
      done={!loadingActive}
    />
  );

  useEffect(() => {
    if (loadError) onFrameStatus?.('error', loadError);
    else if (currentStage && initialViewMode === 'satellite' && !nav.availableViewModes.includes('satellite')) {
      onFrameStatus?.('error', 'El loteo no tiene vista satelital.');
    }
  }, [loadError, currentStage, initialViewMode, nav.availableViewModes, onFrameStatus]);

  if (loadError) {
    return (
      <div className="viewer-load-error" role="alert">
        <p>{loadError}</p>
        <button type="button" onClick={retry}>{t.retry}</button>
      </div>
    );
  }

  if (loading || !group || !visor) {
    return <>{loadingScreen}</>;
  }

  const { panel } = selection;
  const hasRecommended = recommendedIds.size > 0;
  // Lo mismo para el panel lateral (escritorio) y el flotante (celular).
  const lotUiProps = {
    project,
    stageName: currentStage?.name || null,
    stages: nav.stages,
    currentStageId: currentStage?.id,
    stageBusy: nav.stagePending,
    onSelectStage: goToStage,
    onViewLotInStage: openLotInStage,
    viewModes: nav.availableViewModes,
    viewMode,
    onSelectViewMode: nav.selectViewMode,
    annotations: stage.annotations,
    labels: stage.loteLabels,
    services: visor.services ?? null,
    selectedId: selection.selectedLotId,
    onCloseLot: closePanel,
    onPoiSelect: isMap3d ? setMapPoiFocus : selection.flyToPoi,
    onFilterChange: setLotFilter,
    whatsappPhone: group.whatsappPhone,
    hideContactForm: group.hideContactForm,
    origin: VISIT_ORIGIN,
    loteoId: currentStage?.id,
    // Missing in old single-stage data: treat it as on sale.
    launched: currentStage?.launched !== false,
    showcase: IS_SHOWCASE,
  };

  return (
    <>
      {loadingScreen}

      <OnboardingOverlay
        visible={onboarding.visible}
        onDismiss={onboarding.dismiss}
        containerRef={containerRef}
        psvRef={viewerRef}
        sway={viewMode === 'panorama'}
        silenceWhen={panel.isOpen}
        // Panel oculto o no se resuelve recién al titilar: solo una de las dos ramas matchea.
        pulseSelector={layout.usePanel ? 'html.lp-collapsed .lp-reopen, html:not(.lp-collapsed) .lp-tabs button' : '.lf-bar'}
      />

      <Compass
        heading={heading}
        northOffset={northOffset}
        visible={viewMode === 'panorama'}
        logoUrl={project?.logo_primary ?? null}
      />

      {hasRecommended && (
        <button
          type="button"
          className={`recommended-filter-toggle${nav.stages.length > 1 ? ' recommended-filter-toggle--above-switcher' : ''}`}
          onClick={toggleFocusMode}
          aria-pressed={focusMode}
          title={focusMode ? t.recommended.showAllHint : t.recommended.showOnlyHint}
        >
          <span className="recommended-filter-toggle__dot" />
          {focusMode ? t.recommended.showAll : t.recommended.showOnly}
        </button>
      )}

      {viewMode === 'blueprint' ? (
        <BlueprintViewer
          blueprintUrl={visor.blueprintUrl || null}
          annotations={stage.blueprintAnnotations}
          selectedId={panel.markerId}
          onMarkerSelect={selection.handleBlueprintSelect}
          onMarkerHover={() => {}}
          hasStageSwitcher={!layout.usePanel}
          recommendedIds={recommendedIds}
          focusMode={focusMode}
          loteLabels={stage.loteLabels}
          badgeStyle={stage.blueprintBadgeStyle}
          badgeColors={stage.badgeColors}
        />
      ) : isMap3d ? (
        // Satélite y render son la misma escena 3D con otro estilo: la misma
        // instancia sigue montada al pasar de uno a otro y la cámara no salta.
        <Suspense fallback={null}>
          <MapViewer
            ref={mapRef}
            onMapStatus={onFrameStatus}
            variant={viewMode}
            latitude={visor.latitude}
            longitude={visor.longitude}
            annotations={stage.blueprintAnnotations}
            loteLabels={stage.loteLabels}
            geoSurfaces={visor.geoSurfaces}
            geoCalibrationPoints={visor.geoCalibrationPoints}
            selectedId={selection.selectedLotId}
            onMarkerSelect={selectMapLot}
            usePanel={layout.usePanel}
            pois={mapPois}
            northOffset={northOffset}
            panoramaWidth={visor.panoramaWidth}
            selectedPoiId={mapPoiId}
            onPoiSelect={pickMapPoi}
            // Edificios de alrededor: un GeoJSON en R2 aparte de los datos del
            // visor porque pesa cientos de KB; null si el loteo no los tiene.
            buildingsUrl={visor.buildingsUrl ?? null}
            // Nombres de las amenities escritos en el piso o como etiqueta
            // flotante: se elige por proyecto en Visual de la plataforma.
            amenityLabels={project?.amenity_labels === 'floating' ? 'floating' : 'ground'}
          />
        </Suspense>
      ) : (
        <div id="viewer-container" ref={containerRef} />
      )}

      <StageStatus
        loading={nav.stagePending || currentStage?.id !== nav.committedStageId}
        progress={nav.stageProgress}
        error={nav.stageError}
        onRetry={nav.retryStage}
        raised={hasRecommended}
      />

      {layout.usePanel ? (
        <>
          <LotPanel
            {...lotUiProps}
            onSelectLot={openLotFromPanel}
            onHoverLot={hoverLot}
            onToggleCollapsed={togglePanelCollapsed}
          />
          {viewMode === 'panorama' && (
            <MapControls
              onZoomIn={camera.zoomIn}
              onZoomOut={camera.zoomOut}
              onReset={camera.resetView}
              hidden={panel.isOpen && panel.docked}
            />
          )}
          {isMap3d && (
            // "Vista inicial" acá es la general del loteo entero; el lote
            // elegido sigue marcado, solo se aleja la cámara.
            <MapControls
              onZoomIn={() => mapRef.current?.zoomIn()}
              onZoomOut={() => mapRef.current?.zoomOut()}
              onReset={() => mapRef.current?.goToView('overview')}
              onTopView={() => mapRef.current?.goToView('top')}
              hidden={panel.isOpen && panel.docked}
            />
          )}
        </>
      ) : (
        <LotFloat
          {...lotUiProps}
          onSelectLot={openLotFromList}
          compass={viewMode === 'panorama' ? (
            <CompassTape heading={heading} northOffset={northOffset} onNorth={camera.faceNorth} />
          ) : isMap3d ? (
            <MapViewStrip
              onOverview={() => mapRef.current?.goToView('overview')}
              onTopView={() => mapRef.current?.goToView('top')}
            />
          ) : null}
        />
      )}

      <PoiPanel poi={panel.poi} onClose={closePanel} onGoToStage={goToStage} />
      {soonStageName && (
        <StageSoonModal
          stageName={soonStageName}
          projectName={project?.name}
          whatsappPhone={group.whatsappPhone}
          loteoId={currentStage?.id}
          onClose={closeSoonNotice}
        />
      )}
    </>
  );
}
