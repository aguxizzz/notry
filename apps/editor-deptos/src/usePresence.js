import { useEffect, useState } from 'react';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Mantiene montado algo que se va (value → null) durante `ms`, para que pueda animar su
// salida. Devuelve [lo que hay que mostrar, si se está yendo]. `value` tiene que ser estable
// entre renders (un primitivo o el mismo objeto), si no se re-muestra en cada render.
export function usePresence(value, ms = 160) {
  const [shown, setShown] = useState(value);
  const [leaving, setLeaving] = useState(false);
  if (value != null && (shown !== value || leaving)) {
    setShown(value);
    setLeaving(false);
  }
  if (value == null && shown != null && !leaving) setLeaving(true);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(
      () => {
        setShown(null);
        setLeaving(false);
      },
      reducedMotion() ? 0 : ms
    );
    return () => clearTimeout(timer);
  }, [leaving, ms]);

  return [shown, leaving];
}
