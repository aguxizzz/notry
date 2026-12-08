export const formatDate = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
};

/** Entero con separador de miles (es-AR). null/undefined → "0". */
export const formatNumber = (n) => Math.round(n ?? 0).toLocaleString('es-AR');

/** Porcentaje con hasta un decimal: 6,8% / 100%. */
export const formatPercent = (value) => `${value.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%`;

/** Segundos → "45s" / "2m 19s". null si no hay valor (cada vista decide qué mostrar). */
export const formatDuration = (seconds) => {
  if (seconds == null) return null;
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m === 0 ? `${s}s` : `${m}m ${s}s`;
};

/** Short contact timestamp shared by Kanban and the inventory tooltip. */
export function formatRelativeContact(dateStr, now = new Date()) {
  if (!dateStr) return null;
  const date = new Date(dateStr);
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffMins < 1) return 'Ahora';
  if (diffMins < 60) return `Hace ${diffMins}m`;
  if (diffHours < 24) return `Hace ${diffHours}h`;
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return `Hace ${diffDays}d`;
  return date.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
}
