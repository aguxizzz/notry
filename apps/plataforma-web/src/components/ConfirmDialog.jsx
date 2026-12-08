// Adds the linked prospect warning to the shared deletion confirmation.
import DeleteEntityDialog from './DeleteEntityDialog';

export default function ConfirmDialog({ isOpen, lot, loading, onConfirm, onCancel }) {
  if (!isOpen) return null;

  const hasProspects = lot?.prospect_names && lot.prospect_names.length > 0;

  // Lot deletion kept focus on the triggering element when opening the dialog.
  return (
    <DeleteEntityDialog
      isOpen={isOpen}
      title="¿Eliminar lote?"
      entityName={lot?.name}
      loading={loading}
      onConfirm={onConfirm}
      onCancel={onCancel}
      manageFocus={false}
    >
      {hasProspects && (
        <div className="delete-confirm-warning">
          <div className="warning-header">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/>
              <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
            <span>Al eliminar este lote también se eliminarán los siguientes prospectos:</span>
          </div>
          <div className="prospect-list">
            {lot.prospect_names.map((prospectName, index) => (
              <div key={index} className="prospect-item">
                <span className="prospect-dot" />
                {prospectName}
              </div>
            ))}
          </div>
          <p className="warning-note">Si es necesario, puedes reasignar estos prospectos a otros lotes antes de eliminar.</p>
        </div>
      )}
    </DeleteEntityDialog>
  );
}
