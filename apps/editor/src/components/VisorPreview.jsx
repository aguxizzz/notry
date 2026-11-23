// Vista previa del visor de lotes encima del editor: un iframe a preview.html, que es el visor
// real servido por esta misma app (ver src/preview.js). Muestra lo guardado en el back, no el
// estado local, así que avisa cuando hay cambios sin guardar.
import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Monitor, RotateCw, Save, Smartphone, X } from 'lucide-react';
import { API_BASE } from '../api/config';

const DEVICES = [
  { id: 'desktop', label: 'Escritorio', Icon: Monitor },
  { id: 'phone', label: 'Celular', Icon: Smartphone },
];

/** `dirty`/`saving`/`onSave`: los del editor; al terminar de guardar el visor se recarga solo. */
export default function VisorPreview({ loteoId, dirty, saving, onSave, onClose }) {
  const [device, setDevice] = useState('desktop');
  // Sube con "Recargar" o al terminar un guardado: cambiar la key del iframe lo monta de cero.
  const [reloads, setReloads] = useState(0);
  const [wasSaving, setWasSaving] = useState(saving);
  const panel = useRef(null);

  // Guardado terminado (saving pasó de true a false): recarga para mostrar lo nuevo.
  // Se ajusta en el render, como recomienda React para estado derivado de props.
  if (wasSaving !== saving) {
    setWasSaving(saving);
    if (!saving) setReloads((n) => n + 1);
  }

  // El foco en el panel hace que los atajos del editor lo ignoren (ver onKeyDown en App.jsx).
  useEffect(() => panel.current?.focus(), []);

  useEffect(() => {
    // Esc solo llega acá con el foco en el editor; adentro del iframe es del visor.
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Mismo endpoint (sin login) que usa el selector interno del visor; preview=1 lo deja
  // fuera de la analítica y no crea prospectos si se prueba el formulario.
  const dataUrl = `${API_BASE}/loteos/${loteoId}/group_visor_data`;
  const src = `${import.meta.env.BASE_URL}preview.html?preview=1&data=${encodeURIComponent(dataUrl)}`;

  return (
    <div className="visor-preview-overlay">
      <div
        ref={panel}
        className="visor-preview"
        role="dialog"
        aria-modal="true"
        aria-label="Vista previa del visor"
        tabIndex={-1}
      >
        <div className="visor-preview__bar">
          <strong className="visor-preview__title">Vista previa</strong>
          <div className="visor-preview__devices" role="group" aria-label="Tamaño de pantalla">
            {DEVICES.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`editor-icon-btn${device === id ? ' is-active' : ''}`}
                title={label}
                aria-label={label}
                aria-pressed={device === id}
                onClick={() => setDevice(id)}
              >
                <Icon size={17} />
              </button>
            ))}
          </div>

          {(dirty || saving) && (
            <div className="visor-preview__notice" aria-live="polite">
              <span>{saving ? 'Guardando… se recarga al terminar' : 'Hay cambios sin guardar: esto muestra lo último guardado'}</span>
              {!saving && (
                <button type="button" className="editor-btn editor-btn--primary" onClick={onSave}>
                  <Save size={15} />
                  <span>Guardar</span>
                </button>
              )}
            </div>
          )}

          <span className="visor-preview__spacer" />
          <button type="button" className="editor-icon-btn" title="Recargar" aria-label="Recargar" onClick={() => setReloads((n) => n + 1)}>
            <RotateCw size={17} />
          </button>
          <button
            type="button"
            className="editor-icon-btn"
            title="Abrir en otra pestaña"
            aria-label="Abrir en otra pestaña"
            onClick={() => window.open(src, '_blank', 'noopener')}
          >
            <ExternalLink size={17} />
          </button>
          <button type="button" className="editor-icon-btn" title="Cerrar (Esc)" aria-label="Cerrar" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className={`visor-preview__stage visor-preview__stage--${device}`}>
          <iframe key={reloads} src={src} title="Visor de lotes" />
        </div>
      </div>
    </div>
  );
}
