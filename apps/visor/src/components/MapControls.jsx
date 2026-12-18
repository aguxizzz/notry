// Controles sobre la foto o el mapa: brújula en cinta y vistas del mapa en el
// celular, botones de zoom y vista en escritorio. Textos de i18n.js.
import { useLayoutEffect, useRef } from 'react';
import { Ico } from './LotUi.jsx';
import { headingDegrees } from '../headingStore.js';
import { I } from '../icons/uiIcons.js';
import { t } from '../i18n.js';

// Brújula horizontal del flotante (celular): una cinta de rumbos que corre
// debajo de los modos de vista; la marca dorada del centro es hacia dónde se
// mira. Tocarla gira la cámara hacia el norte. Los rumbos se repiten de -180°
// a 540° para que la cinta siempre llene el ancho.
const TAPE_PX_PER_DEG = 2.4;
// Rumbos en el idioma del visor (en alemán el este es "O", en portugués "L").
const TAPE_LABELS = t.cardinal;
const TAPE_MARKS = Array.from({ length: 49 }, (_, i) => i * 15 - 180);

// `heading` es el store de rumbo (headingStore.js): la cinta se corre directo
// en el DOM, sin re-render.
export function CompassTape({ heading, northOffset, onNorth }) {
  const buttonRef = useRef(null);
  const trackRef = useRef(null);
  const shown = northOffset !== null && northOffset !== undefined;

  useLayoutEffect(() => {
    if (!shown) return undefined;
    let lastLabel = null;
    return heading.subscribe((yaw) => {
      const deg = headingDegrees(yaw, northOffset);
      if (trackRef.current) trackRef.current.style.transform = `translateX(${-(deg + 180) * TAPE_PX_PER_DEG}px)`;
      // El aria-label solo cambia con el grado entero.
      const label = t.controls.heading(Math.round(deg) % 360);
      if (label !== lastLabel && buttonRef.current) {
        buttonRef.current.setAttribute('aria-label', label);
        lastLabel = label;
      }
    });
  }, [heading, northOffset, shown]);

  if (!shown) return null;
  return (
    <button ref={buttonRef} type="button" className="lf-tape" onClick={onNorth} aria-label={t.controls.lookNorth}>
      <span ref={trackRef} className="lf-tape-track" aria-hidden="true">
        {TAPE_MARKS.map((deg) => {
          const label = TAPE_LABELS[(deg + 360) % 360];
          return (
            <span
              key={deg}
              className={`lf-tape-mark${label ? ' is-label' : ''}${deg % 360 === 0 ? ' is-north' : ''}`}
              style={{ left: `${(deg + 180) * TAPE_PX_PER_DEG}px` }}
            >
              {label ?? ''}
            </span>
          );
        })}
      </span>
    </button>
  );
}

// Vistas del mapa 3D en el celular: va en el mismo lugar que la cinta de la
// brújula (última franja de la tarjeta de arriba), que en satélite/render no
// se muestra. Sin +/−: en el celular el zoom es con pellizco.
export function MapViewStrip({ onOverview, onTopView }) {
  return (
    <div className="lf-views" role="group" aria-label={t.controls.mapViews}>
      <button type="button" onClick={onOverview}><Ico d={I.home} />{t.controls.overview}</button>
      <button type="button" onClick={onTopView}><Ico d={I.topView} />{t.controls.fromAbove}</button>
    </div>
  );
}

// `onTopView` solo lo pasa el mapa 3D (satélite/render): suma el botón de la
// vista desde arriba. En el panorama no aplica.
export function MapControls({ onZoomIn, onZoomOut, onReset, onTopView, hidden = false }) {
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.();
  };
  return (
    <div className={`lp-map-ctrl${hidden ? ' is-hidden' : ''}`} role="group" aria-label={t.controls.label}>
      <button type="button" onClick={onZoomIn} aria-label={t.controls.zoomIn} title={t.controls.zoomIn}><Ico d={I.plus} /></button>
      <button type="button" onClick={onZoomOut} aria-label={t.controls.zoomOut} title={t.controls.zoomOut}><Ico d={I.minus} /></button>
      <button type="button" onClick={onReset} aria-label={t.controls.reset} title={t.controls.reset}><Ico d={I.home} /></button>
      {onTopView && (
        <button type="button" onClick={onTopView} aria-label={t.controls.topView} title={t.controls.topView}><Ico d={I.topView} /></button>
      )}
      <button type="button" onClick={toggleFullscreen} aria-label={t.controls.fullscreen} title={t.controls.fullscreen}><Ico d={I.expand} /></button>
    </div>
  );
}
