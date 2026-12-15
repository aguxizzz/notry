// Renders field-driven forms for lots and prospects using the shared scrollable dialog layout.
import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import Button from './Button';
import Select from './Select';
import './Modal.css';

export default function EditEntityModal({
  isOpen,
  isClosing,
  title,
  fields,
  secondaryFields = [],
  formData,
  onFormChange,
  onSubmit,
  onClose,
  loading,
  error,
  warning,
  secondaryActions = [],
  submitLabel = 'Guardar',
  wide = false,
  media,
}) {
  const modalRef = useRef(null);
  const scrollBodyRef = useRef(null);
  const previousActiveElementRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    if (isOpen && !isClosing) {
      // Store the element that had focus before modal opened
      previousActiveElementRef.current = document.activeElement;

      // Move focus to first focusable element in modal
      const timer = setTimeout(() => {
        if (modalRef.current) {
          const focusableElements = modalRef.current.querySelectorAll(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          );
          if (focusableElements.length > 0) {
            focusableElements[0].focus();
          }
        }
      }, 0);

      return () => clearTimeout(timer);
    }
  }, [isOpen, isClosing]);

  useEffect(() => {
    if (!isOpen && previousActiveElementRef.current) {
      // Restore focus to the element that triggered the modal
      previousActiveElementRef.current.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    // Show validation and save errors even in a short viewport.
    const body = scrollBodyRef.current;
    if (error && body) body.scrollTop = body.scrollHeight;
  }, [error]);

  if (!isOpen) return null;

  return (
    <div
      className={`modal-overlay modal-overlay--form${isClosing ? ' modal-overlay--closing' : ''}`}
      onClick={loading || isClosing ? undefined : onClose}
    >
      <div
        ref={modalRef}
        className={`modal-card modal-form${wide ? ' modal-card--wide' : ''}${media ? ' modal-form--panes' : ''}`}
        onClick={e => e.stopPropagation()}
        aria-modal="true"
        role="dialog"
        aria-labelledby={titleId}
      >
        <header className="modal-form__header">
          <h3 id={titleId}>{title}</h3>
          <button type="button" className="modal-form__close" aria-label="Cerrar" onClick={onClose} disabled={loading || isClosing}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <form onSubmit={onSubmit}>
          <div className="modal-form__body" ref={scrollBodyRef}>
            <div className={media ? 'modal-form__panes modal-form__panes--balanced' : undefined}>
              <div className="modal-form__pane">
                <div className="modal-form__fields">
                  {/* Keep the geometry warning close to the selector near the top. */}
                  {warning && <div className="status-message warning" role="alert">{warning}</div>}
                  {renderFieldRows(fields, formData, onFormChange)}
                </div>
              </div>
              {media && (
                <div className="modal-form__pane modal-form__media">
                  <div className="modal-form__fields">
                    {renderFieldRows(secondaryFields, formData, onFormChange)}
                  </div>
                  {media}
                </div>
              )}
            </div>
            {error && <div className="status-message error" role="alert">{error}</div>}
          </div>

          <div className="modal-footer">
            {secondaryActions.length > 0 && (
              <div className="modal-footer-secondary">
                {secondaryActions.map((action, idx) => (
                  <Button
                    key={idx}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={action.onClick}
                    disabled={action.disabled}
                    loading={action.loading}
                  >
                    {action.label}
                  </Button>
                ))}
              </div>
            )}
            <div className="modal-footer-actions">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                disabled={loading || isClosing}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={loading || isClosing}
                loading={loading}
              >
                {submitLabel}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

// Render both panes with the same inputs and allow an explicit three-field row.
function renderFieldRows(fields, formData, onFormChange) {
  return fields.map((field, index) => {
    if (field.type !== 'group') return renderField(field, formData, onFormChange);
    if (field.fields.length === 1) return renderField(field.fields[0], formData, onFormChange);
    return (
      <div key={index} className={field.fields.length === 3 ? 'modal-form__row-3' : 'form-row-2'}>
        {field.fields.map(item => renderField(item, formData, onFormChange))}
      </div>
    );
  });
}

const NUMBER_INPUT_ALLOWED_CONTROL_KEYS = [
  'Backspace', 'Delete', 'Tab', 'Escape', 'Enter',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End',
];

function handleNumberKeyDown(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (NUMBER_INPUT_ALLOWED_CONTROL_KEYS.includes(e.key)) return;
  if (/^[0-9]$/.test(e.key)) return;
  if (e.key === '.' || e.key === '-') return;
  e.preventDefault();
}

function handleNumberPaste(e) {
  const pasted = e.clipboardData.getData('text');
  if (!/^-?[0-9]*\.?[0-9]*$/.test(pasted)) {
    e.preventDefault();
  }
}

function renderField(field, formData, onFormChange) {
  const { name, label, type = 'text', required = false, placeholder, step, min, max, maxLength, options, disabled = false } = field;
  const value = formData[name] ?? '';

  if (type === 'select') {
    return (
      <Select
        key={name}
        id={`field-${name}`}
        label={label}
        value={value}
        onChange={e => onFormChange(name, e.target.value)}
        options={options}
        disabled={disabled}
      />
    );
  }

  if (type === 'textarea') {
    return (
      <div key={name} className="form-group">
        <label htmlFor={`field-${name}`}>{label}{required && ' *'}</label>
        <textarea
          id={`field-${name}`}
          required={required}
          value={value}
          onChange={e => onFormChange(name, e.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          disabled={disabled}
          autoComplete="off"
        />
        {maxLength && (
          <p className="form-hint" style={{ textAlign: 'right' }}>{value.length}/{maxLength}</p>
        )}
      </div>
    );
  }

  return (
    <div key={name} className="form-group">
      <label htmlFor={`field-${name}`}>{label}{required && ' *'}</label>
      <input
        id={`field-${name}`}
        type={type}
        required={required}
        value={value}
        onChange={e => onFormChange(name, e.target.value)}
        placeholder={placeholder}
        step={step}
        min={min}
        max={max}
        maxLength={maxLength}
        disabled={disabled}
        autoComplete="off"
        onKeyDown={type === 'number' ? handleNumberKeyDown : undefined}
        onPaste={type === 'number' ? handleNumberPaste : undefined}
      />
    </div>
  );
}
