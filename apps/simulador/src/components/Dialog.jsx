// Modal built on the native <dialog>: the browser traps focus, closes on Escape, makes the
// page behind inert and gives focus back on close. Used for the budget sheet and the modals.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { t } from '../i18n.js';
import './Dialog.css';

/**
 * Controlled by `open`. `onClose` runs however it closes (Escape, backdrop, X button), so the
 * parent only flips its state there. `variant="sheet"` slides it up from the bottom on phones.
 * Without `title` there's no header row: the content brings its own heading and close button,
 * and `label` names the dialog for screen readers. A new `scrollKey` scrolls it back to the top,
 * for a dialog that changes content while open (lot detail → consultation).
 */
export default function Dialog({ open, onClose, title, label = title, variant, scrollKey, children }) {
  const ref = useRef(null);

  // The guide measures its labels before the first paint, so the dialog must already be visible.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    ref.current.scrollTop = 0;
  }, [scrollKey]);

  return (
    <dialog
      ref={ref}
      className={`sim-dialog${variant ? ` sim-dialog--${variant}` : ''}`}
      aria-label={label}
      onClose={onClose}
      // The body fills the dialog box, so a click landing on <dialog> itself hit the backdrop.
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    >
      <div className="sim-dialog__body">
        {title && (
          <div className="sim-dialog__head">
            <h2>{title}</h2>
            <button type="button" className="sim-icon-button" aria-label={t.close} onClick={() => ref.current.close()}><X /></button>
          </div>
        )}
        {children}
      </div>
    </dialog>
  );
}
