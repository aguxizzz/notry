// Combines the shared entity form with the URL-only photo gallery for both lot modes.
import { useState } from 'react';
import EditEntityModal from '../../ui/components/EditEntityModal';
import LoadingGalleryField from '../LoadingGalleryField';

export default function LotFormModal({
  fields, formData, onFormChange, onSubmit, loading, photos = [], photosError,
  uploadFn, onUploadEvent, ...dialogProps
}) {
  const [uploading, setUploading] = useState(false);
  const imageUrls = formData.image_urls ?? photos;

  return (
    <EditEntityModal
      {...dialogProps}
      fields={fields.filter(field => field.pane !== 'secondary')}
      secondaryFields={fields.filter(field => field.pane === 'secondary')}
      formData={formData}
      onFormChange={onFormChange}
      loading={loading || uploading}
      onSubmit={event => {
        // Only save URLs once the whole selected batch has finished uploading.
        if (uploading) event.preventDefault();
        else onSubmit(event);
      }}
      media={(
        <>
          <h4>Imágenes del lote</h4>
          {photosError ? (
            <p className="form-error" role="alert">No se pudieron cargar las fotos. Cerrá el modal y volvé a abrirlo para reintentar.</p>
          ) : imageUrls === null ? (
            <p className="form-hint" role="status">Cargando fotos…</p>
          ) : (
            <LoadingGalleryField
              label={null}
              value={imageUrls.map(url => ({ url }))}
              onChange={items => onFormChange('image_urls', items.map(item => item.url))}
              uploadFn={uploadFn}
              onUploadEvent={onUploadEvent}
              onUploadingChange={setUploading}
              kind="lotes"
              uploadLabel="Foto del lote"
              maxPhotos={Infinity}
              showCaptions={false}
              disabled={loading || dialogProps.isClosing}
            />
          )}
        </>
      )}
    />
  );
}
