import { useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../ui/components';
import '../ui/components/Modal.css';

/**
 * Confirmación compartida para borrados y otras acciones de la plataforma.
 * Los borrados de inventario y prospectos se muestran en su lugar dentro del árbol.
 */
export default function ConfirmModal({
  isOpen,
  title = '¿Confirmar acción?',
  message,
  confirmLabel = 'Eliminar',
  cancelLabel = 'Cancelar',
  loading = false,
  // Keeps confirm off while the caller still checks something (e.g. counting what a delete takes).
  confirmDisabled = false,
  onConfirm,
  onCancel,
  inline = false,
  manageFocus = true,
  children,
}) {
  const modalRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!manageFocus) return;
    if (isOpen) {
      previousFocusRef.current = document.activeElement;
      const focusable = modalRef.current?.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable?.length > 0) focusable[0].focus();
    } else {
      previousFocusRef.current?.focus();
    }
  }, [isOpen, manageFocus]);

  if (!isOpen) return null;

  const dialog = (
    <div className="modal-overlay" onClick={onCancel}>
      <div
        ref={modalRef}
        className="modal-card delete-confirm"
        onClick={e => e.stopPropagation()}
        aria-modal="true"
        role="dialog"
      >
        <div className="confirm-icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
        </div>
        <h3 className="confirm-title">{title}</h3>
        {message && <p className="confirm-message">{message}</p>}
        {children}
        <div className="confirm-actions">
          <Button variant="outline" size="sm" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button size="sm" onClick={onConfirm} disabled={loading || confirmDisabled} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
  return inline ? dialog : createPortal(dialog, document.body);
}
