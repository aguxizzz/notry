import { useState } from 'react';
import { bulkSaveLoteo } from '../api/loteos';
import {
  polygonChanged, poiChanged, buildLotItem, buildPoiUpdateItem, buildPoiCreateItem, isPendingPoiValid,
} from '../utils/saveAllPayload';
import { useUIFeedback } from './useUIFeedback';
import { withoutEmptyTexts } from '../utils/geoSurfaces';

// `changes` sale de detectChanges (utils/editorChanges): la misma detección
// que el indicador de "cambios sin guardar" y el borrador.
// `storeLocalPendings` sends the pending plano lots that only live in this tab as drafts and
// resolves to how many it stored (useLotDrafts).
export function useSaveAll({ annotations, setAnnotations, token, loteoId, savedAnnotationsRef, onAfterSave, changes, storeLocalPendings, calibrationPoints, savedCalibrationRef, geoCalibrationPoints, savedGeoCalibrationRef, renderSurfaces, savedRenderSurfacesRef, geoSurfaces, savedGeoSurfacesRef }) {
  const { notify } = useUIFeedback();
  const [isSavingAll, setIsSavingAll] = useState(false);
  const [sessionExpiredDuringSave, setSessionExpiredDuringSave] = useState(false);

  const handleSaveAll = async () => {
    setIsSavingAll(true);

    try {
      const savedMap = new Map(
        (savedAnnotationsRef?.current ?? []).map(a => [a.uuid ?? a.id, a])
      );

      const textAnnotations = annotations.filter(a => a.type === 'text');
      const textChanged = changes.text;

      // Un lote con `creating` todavía espera su id real del POST /lots: se
      // deja afuera porque se mandaría con el id temporal.
      const allPolygons = annotations.filter(a => a.type === 'polygon' && !a.pending && !a.creating && (a.uuid || a.id));
      const polygonsWithUuid = allPolygons.filter(m => polygonChanged(m, savedMap.get(m.uuid ?? m.id)));

      const pendingPois = annotations.filter(a => a.type === 'poi' && a.pending);
      if (pendingPois.length > 0 && !loteoId) {
        notify('No se encontró el loteo_id para guardar los lugares nuevos.', { variant: 'error' });
        return;
      }
      const invalidPendingPoi = pendingPois.find(poi => !isPendingPoiValid(poi));
      if (invalidPendingPoi) {
        notify('Revisá que cada lugar nuevo tenga título y ubicación antes de guardar.', { variant: 'error' });
        return;
      }

      const allPois = annotations.filter(a => a.type === 'poi' && !a.pending && (a.uuid || a.id));
      const poisWithUuid = allPois.filter(p => poiChanged(p, savedMap.get(p.uuid ?? p.id)));

      const pendingLots = annotations.filter(a => a.type === 'polygon' && a.pending);

      const calibrationChanged = changes.calibration;
      const geoCalibrationChanged = changes.geoCalibration;
      const renderSurfacesChanged = changes.renderSurfaces;
      const geoSurfacesChanged = changes.geoSurfaces;

      if ((calibrationChanged || geoCalibrationChanged || geoSurfacesChanged || renderSurfacesChanged) && !loteoId) {
        notify('No se encontró el loteo_id para guardar los cambios del loteo.', { variant: 'error' });
        return;
      }

      if (!textChanged && polygonsWithUuid.length === 0 && pendingPois.length === 0 && poisWithUuid.length === 0 && !calibrationChanged && !geoCalibrationChanged && !renderSurfacesChanged && !geoSurfacesChanged) {
        const stored = await storeLocalPendings();
        if (stored > 0) {
          notify(`${stored} lote(s) pendientes guardados. Se pueden completar acá o desde el MCP.`, { variant: 'success' });
          return;
        }
        if (pendingLots.length > 0) {
          notify(
            `${pendingLots.length} lote(s) siguen pendientes. Abrí cada uno y elegí “Crear lote” o “Asignar existente” antes de guardarlos.`,
            { variant: 'warning' }
          );
          return;
        }
        notify('Sin cambios para guardar.', { variant: 'info' });
        return;
      }

      const payload = {
        ...(textChanged ? { text_annotations: textAnnotations } : {}),
        ...(calibrationChanged ? { calibration_points: calibrationPoints ?? [] } : {}),
        ...(geoCalibrationChanged ? { geo_calibration_points: geoCalibrationPoints ?? [] } : {}),
        // App deriva calles y manzanas del plano; viajan en la misma operación que sus calibraciones.
        ...(renderSurfacesChanged ? { render_surfaces: renderSurfaces } : {}),
        // Siempre el objeto entero: listas vacías borran lo guardado (null no tocaría la columna).
        // Los textos que quedaron vacíos (se borró todo lo escrito) no viajan:
        // no se ven ni se pueden clickear, y el back pide al menos una letra.
        ...(geoSurfacesChanged ? { geo_surfaces: withoutEmptyTexts(geoSurfaces) } : {}),
        lots: polygonsWithUuid.map(marker => buildLotItem(marker, savedMap)),
        pois_create: pendingPois.map(buildPoiCreateItem),
        pois_update: poisWithUuid.map(buildPoiUpdateItem),
      };

      let result;
      try {
        result = await bulkSaveLoteo(token, loteoId, payload);
      } catch (error) {
        // 401: banner de sesión vencida en vez de logout directo — así el
        // trabajo sin guardar sigue en pantalla (y en el borrador local).
        if (error.isUnauthorized) setSessionExpiredDuringSave(true);
        else if (error.timeout) notify('El servidor tardó demasiado en responder. Tu trabajo se guardó localmente. Intenta guardar de nuevo en unos segundos.', { variant: 'warning' });
        else if (error.network) notify('Error de conexión al guardar.', { variant: 'error' });
        else notify(error.detail ? `No se pudo guardar: ${error.detail}` : 'No se pudo guardar. Nada se modificó.', { variant: 'error' });
        return;
      }

      const createdByLocalId = new Map(
        result.pois_created.map(({ client_id, poi }) => [client_id, poi])
      );
      let workingAnnotations = annotations;
      if (createdByLocalId.size > 0) {
        const applyCreatedPois = currentAnnotations => currentAnnotations.map(annotation => {
          const created = createdByLocalId.get(String(annotation.id));
          if (!created) return annotation;
          return {
            ...created,
            ...annotation,
            id: created.id,
            uuid: created.id,
            pending: false,
            tooltip: annotation.tooltip ?? created.title,
            title: annotation.title ?? annotation.tooltip ?? created.title,
            variant: annotation.variant ?? created.marker_variant ?? 'callout',
          };
        });
        workingAnnotations = applyCreatedPois(annotations);
        setAnnotations?.(applyCreatedPois);
      }

      if (savedAnnotationsRef) {
        savedAnnotationsRef.current = workingAnnotations
          .filter(annotation => !(annotation.type === 'polygon' && annotation.pending))
          .map(annotation => ({ ...annotation }));
      }
      if (savedCalibrationRef) savedCalibrationRef.current = calibrationPoints ?? [];
      if (savedGeoCalibrationRef) savedGeoCalibrationRef.current = geoCalibrationPoints ?? [];
      if (savedRenderSurfacesRef) savedRenderSurfacesRef.current = renderSurfaces ?? null;
      if (savedGeoSurfacesRef) savedGeoSurfacesRef.current = geoSurfaces;
      if (pendingLots.length === 0) onAfterSave?.();
      // After the snapshot reset above, which leaves pending lots out: storing them adds their
      // drafts to it, and doing it before would have them wiped right away.
      const storedPendings = await storeLocalPendings();

      const parts = [];
      if (storedPendings > 0) parts.push(`${storedPendings} lote(s) pendientes guardados`);
      if (result.loteo_updated) parts.push('datos del loteo guardados');
      if (result.lots_updated.length > 0) parts.push(`${result.lots_updated.length} lote(s) actualizados`);
      if (result.pois_created.length > 0) parts.push(`${result.pois_created.length} lugar(es) creados`);
      if (result.pois_updated.length > 0) parts.push(`${result.pois_updated.length} POI(s) actualizados`);
      if (pendingLots.length > 0) parts.push(`${pendingLots.length} lote(s) todavía pendientes`);

      notify(parts.length ? parts.join(' · ') : 'Sin cambios para guardar.', {
        variant: pendingLots.length > 0 ? 'warning' : 'success',
      });
    } catch (error) {
      // Los errores del request se manejan arriba; esto es un bug del editor
      // (armando el payload o aplicando la respuesta).
      console.error('useSaveAll: error inesperado', error);
      notify('Error inesperado al guardar. Recargá la página antes de seguir editando.', { variant: 'error' });
    } finally {
      setIsSavingAll(false);
    }
  };

  return {
    isSavingAll,
    sessionExpiredDuringSave,
    clearSessionExpired: () => setSessionExpiredDuringSave(false),
    handleSaveAll,
  };
}
