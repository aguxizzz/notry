// Shared loteo form. Both modes use the same scrollable two-pane dialog.
import React, { useRef, useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Button, Loader, Switch } from '../../ui/components';
import '../../ui/components/Modal.css';
import './LoteoFormModal.css';
import ImageUploadField from '../ImageUploadField';
import LoadingGalleryField from '../LoadingGalleryField';
import LocationPickerMap from '../LocationPickerMap';

/**
 * LoteoFormModal — unified modal for creating and editing loteos.
 *
 * @param {Object} props
 * @param {'create' | 'edit'} props.mode
 * @param {boolean} props.isOpen
 * @param {boolean} [props.isClosing] - true during the 200ms closing animation (edit mode only)
 * @param {Function} props.onClose
 * @param {Object} props.formData - { name, slug, launched, image_url, blueprint_url, loading_gallery }
 * @param {Function} props.onFieldChange - (field, value) => void
 * @param {Function} props.onSubmit
 * @param {boolean} props.loading
 * @param {string|null} props.error
 * @param {Function} props.apiFetch
 */
export default function LoteoFormModal({
  mode,
  isOpen,
  isClosing,
  onClose,
  formData,
  onFieldChange,
  onSubmit,
  loading,
  error,
  apiFetch,
  uploadFn,
  onUploadEvent,
}) {
  const modalRef = useRef(null);
  const locationButtonRef = useRef(null);
  const locationPanelRef = useRef(null);
  const scrollBodyRef = useRef(null);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);

  const isCreate = mode === 'create';
  const titleId = `loteo-${mode}-title`;
  const slugHintId = `loteo-${mode}-slug-hint`;
  const hasCoords =
    formData.latitude !== '' && formData.latitude != null &&
    formData.longitude !== '' && formData.longitude != null;

  useEffect(() => {
    if (!isOpen || isClosing) return;
    const previousFocus = document.activeElement;
    const focusable = modalRef.current?.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable?.length > 0) focusable[0].focus();
    // Restore focus when the dialog closes, including when the exit animation starts.
    return () => previousFocus?.focus();
  }, [isOpen, isClosing]);

  useEffect(() => {
    if (!isOpen || !locationPickerOpen) return;
    const trigger = locationButtonRef.current;
    locationPanelRef.current?.querySelector('button')?.focus();
    // Focus can return once React removes inert from the parent dialog.
    return () => trigger?.focus();
  }, [isOpen, locationPickerOpen]);

  useEffect(() => {
    const body = scrollBodyRef.current;
    // The save error is the last row. Scroll the body without moving the page behind it.
    if (error && body) body.scrollTop = body.scrollHeight;
  }, [error]);

  if (!isOpen) return null;

  const closeLocationPicker = () => setLocationPickerOpen(false);

  // The active dialog changes when the map opens, so Tab stays in the top layer.
  function handleKeyDown(event) {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      if (locationPickerOpen) closeLocationPicker();
      else if (!loading && !isClosing) onClose();
      return;
    }
    if (event.key !== 'Tab') return;

    const panel = locationPickerOpen ? locationPanelRef.current : modalRef.current;
    const controls = [...panel.querySelectorAll('button, a[href], input, select, textarea, [tabindex]')]
      .filter(control => control.tabIndex >= 0 && !control.matches(':disabled') && control.getClientRects().length > 0);
    const boundary = event.shiftKey ? controls[0] : controls.at(-1);
    if (event.target !== boundary) return;
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
  }

  // Keep the data and location together in the reading order on narrow screens.
  const dataFields = (
    <>
      <div className="form-group">
        <label htmlFor={isCreate ? 'loteo-name' : 'edit-loteo-name'}>Nombre</label>
        <input
          id={isCreate ? 'loteo-name' : 'edit-loteo-name'}
          type="text"
          required
          value={formData.name}
          onChange={e => onFieldChange('name', e.target.value)}
          autoComplete="off"
        />
      </div>
      <div className="form-group">
        <label htmlFor={isCreate ? 'loteo-slug' : 'edit-loteo-slug'}>Slug</label>
        <input
          id={isCreate ? 'loteo-slug' : 'edit-loteo-slug'}
          type="text"
          required
          value={formData.slug}
          onChange={e => onFieldChange('slug', e.target.value)}
          autoComplete="off"
          aria-describedby={slugHintId}
        />
        <p className="form-hint" id={slugHintId}>
          Se usa en el enlace del visor.
        </p>
      </div>
      <div className="form-group">
        <Switch
          id={isCreate ? 'loteo-launched' : 'edit-loteo-launched'}
          label="Etapa a la venta"
          hint="Apagado, el visor la muestra como «Próximamente» y no deja entrar a verla."
          checked={formData.launched}
          onChange={v => onFieldChange('launched', v)}
        />
      </div>
    </>
  );
  const coverField = (
    <div className="form-group">
      <ImageUploadField
        label="Imagen de portada"
        layout="card"
        value={formData.image_url}
        thumbnailUrl={formData.thumbnail_url}
        onUpload={({ url, thumbnailUrl, width, height }) => {
          onFieldChange('image_url', url);
          onFieldChange('thumbnail_url', thumbnailUrl);
          onFieldChange('panorama_width', width);
          onFieldChange('panorama_height', height);
        }}
        apiFetch={apiFetch}
        uploadFn={uploadFn}
        onUploadEvent={onUploadEvent}
        kind="panorama"
      />
    </div>
  );
  const planField = (
    <div className="form-group">
      <ImageUploadField
        label="Plano (blueprint)"
        layout="card"
        value={formData.blueprint_url}
        thumbnailUrl={formData.blueprint_thumbnail_url}
        onUpload={({ url, thumbnailUrl }) => {
          // keep the upload's thumbnail too, so small previews don't load the full blueprint
          onFieldChange('blueprint_url', url);
          onFieldChange('blueprint_thumbnail_url', thumbnailUrl);
        }}
        apiFetch={apiFetch}
        uploadFn={uploadFn}
        onUploadEvent={onUploadEvent}
        kind="plano"
      />
    </div>
  );
  const galleryField = (
    <div className="form-group">
      <LoadingGalleryField
        value={formData.loading_gallery}
        onChange={gallery => onFieldChange('loading_gallery', gallery)}
        hint="Se muestran mientras carga el recorrido 360°. Si el loteo no tiene, se usan las del proyecto."
        uploadFn={uploadFn}
        onUploadEvent={onUploadEvent}
      />
    </div>
  );
  const locationField = (
    <div className="form-group loteo-location-field">
      <span className="form-label">Ubicación</span>
      <div className="location-summary">
        <span className="location-summary__coords">
          {hasCoords
            ? `${Number(formData.latitude).toFixed(6)}, ${Number(formData.longitude).toFixed(6)}`
            : 'Sin definir'}
        </span>
        <Button
          ref={locationButtonRef}
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setLocationPickerOpen(true)}
          disabled={loading || isClosing}
        >
          Seleccionar ubicación
        </Button>
      </div>
    </div>
  );
  const errorMessage = error && (
    <div className="status-message error" role="alert">
      <AlertTriangle aria-hidden="true" />
      {error}
    </div>
  );

  return (
    <div
      className={`modal-overlay modal-overlay--form${isClosing ? ' modal-overlay--closing' : ''}`}
      onClick={loading || isClosing ? undefined : onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={modalRef}
        className="modal-card modal-form modal-form--panes loteo-edit"
        onClick={e => e.stopPropagation()}
        aria-labelledby={titleId}
        aria-modal={locationPickerOpen ? undefined : true}
        inert={locationPickerOpen}
        role="dialog"
      >
        <header className="modal-form__header">
          <div>
            <h3 id={titleId}>{isCreate ? 'Nuevo loteo' : 'Editar loteo'}</h3>
            {!isCreate && <p className="form-hint" title={formData.name}>{formData.name}</p>}
          </div>
          <button type="button" className="modal-form__close" aria-label="Cerrar" onClick={onClose} disabled={loading}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <form onSubmit={onSubmit}>
          <div className="modal-form__body" ref={scrollBodyRef}>
            <div className="modal-form__panes">
              <section className="modal-form__pane loteo-edit__pane" aria-labelledby={`loteo-${mode}-data`}>
                <h4 id={`loteo-${mode}-data`}>Datos del loteo</h4>
                {dataFields}
                {locationField}
              </section>
              <section className="modal-form__pane modal-form__media loteo-edit__pane loteo-edit__media" aria-labelledby={`loteo-${mode}-media`}>
                <h4 id={`loteo-${mode}-media`}>Imágenes del visor</h4>
                <div className="loteo-edit__image-pair">{coverField}{planField}</div>
                {galleryField}
              </section>
            </div>
            {errorMessage}
          </div>
          <div className="modal-footer">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={loading}
            >
              Cancelar
            </Button>
            <Button type="submit" size="sm" loading={loading} aria-label={loading ? 'Guardando' : undefined}>
              {loading ? <Loader size="sm" /> : isCreate ? 'Crear' : 'Guardar cambios'}
            </Button>
          </div>
        </form>
      </div>
      {locationPickerOpen && (
        <div
          className="location-overlay"
          onClick={e => {
            e.stopPropagation();
            closeLocationPicker();
          }}
        >
          <div
            className="location-overlay__panel"
            ref={locationPanelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${titleId}-location`}
            onClick={e => e.stopPropagation()}
          >
            <div className="location-overlay__header">
              <h4 id={`${titleId}-location`}>Seleccionar ubicación</h4>
              <button
                type="button"
                className="location-overlay__close"
                onClick={closeLocationPicker}
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            <LocationPickerMap
              latitude={formData.latitude === '' ? null : formData.latitude}
              longitude={formData.longitude === '' ? null : formData.longitude}
              onChange={({ latitude, longitude }) => {
                onFieldChange('latitude', latitude);
                onFieldChange('longitude', longitude);
              }}
            />
            <div className="form-group form-group--coords location-overlay__coords">
              <div>
                <label htmlFor={isCreate ? 'loteo-latitude' : 'edit-loteo-latitude'}>Latitud</label>
                <input
                  id={isCreate ? 'loteo-latitude' : 'edit-loteo-latitude'}
                  type="number"
                  step="any"
                  value={formData.latitude}
                  onChange={e => onFieldChange('latitude', e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div>
                <label htmlFor={isCreate ? 'loteo-longitude' : 'edit-loteo-longitude'}>Longitud</label>
                <input
                  id={isCreate ? 'loteo-longitude' : 'edit-loteo-longitude'}
                  type="number"
                  step="any"
                  value={formData.longitude}
                  onChange={e => onFieldChange('longitude', e.target.value)}
                  autoComplete="off"
                />
              </div>
            </div>
            <div className="location-overlay__footer">
              <Button type="button" size="sm" onClick={closeLocationPicker}>
                Listo
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
