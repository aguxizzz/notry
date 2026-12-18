// Formato de datos del lote y registro local de precalificaciones enviadas.
import { LOCALE, t } from './i18n.js';

// Etiqueta del estado en el idioma del visor (ver i18n.js).
export const STATUS_LABEL = t.status;

// Consulta general (no de un lote) por WhatsApp.
export const projectWaText = (project, stageName) => t.whatsapp.project(project?.name ?? stageName);

// El "$" queda en todos los idiomas: el visor no sabe en qué moneda carga el precio cada proyecto.
export const formatPrice = (price) => {
  if (!price) return '';
  const num = parseFloat(price);
  if (isNaN(num)) return price;
  return `$${num.toLocaleString(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
};

const SUBMITTED_LOTS_KEY = 'notry_precal_submitted';

export const getSubmittedLotsSet = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(SUBMITTED_LOTS_KEY));
    return new Set(Array.isArray(raw) ? raw : []);
  } catch {
    return new Set();
  }
};

export const markLotAsSubmitted = (key) => {
  try {
    const set = getSubmittedLotsSet();
    set.add(key);
    localStorage.setItem(SUBMITTED_LOTS_KEY, JSON.stringify([...set]));
  } catch {
    // localStorage no disponible (modo privado, etc.) — no bloqueante
  }
};
