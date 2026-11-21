import { useState } from 'react';
import { usePresence } from '../usePresence.js';
import ConfirmDialog from './ConfirmDialog.jsx';

// Reemplazo de window.confirm: `await confirm({ title, message, confirmLabel })` → true/false.
// La promesa se resuelve al cerrar; el diálogo queda montado un instante más para animar la salida.
export function useConfirm() {
  const [request, setRequest] = useState(null);
  const [shown, leaving] = usePresence(request);

  const confirm = (opts) =>
    new Promise((resolve) => {
      setRequest({ ...opts, resolve });
    });

  const close = (result) => {
    request?.resolve(result);
    setRequest(null);
  };

  const dialog = shown && <ConfirmDialog {...shown} leaving={leaving} onClose={close} />;
  return [confirm, dialog];
}
