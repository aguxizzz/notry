// Builds the filter for partial deletes in Cuenta → Datos (DataPanel): visor measurements
// and recent activity. Dates are Buenos Aires calendar days, the same the back uses for Análisis.

const ANALYTICS_TZ = 'America/Argentina/Buenos_Aires';

// Presets for the "Período" select; 'custom' shows the two date inputs.
export const RESET_PERIODS = [
  { value: 'all', label: 'Todo el historial' },
  { value: '1', label: 'Hoy' },
  { value: '7', label: 'Últimos 7 días' },
  { value: '30', label: 'Últimos 30 días' },
  { value: 'custom', label: 'Rango de fechas' },
];

/** Today's date in Buenos Aires as YYYY-MM-DD, whatever the browser's timezone. */
export function todayInAnalyticsTz(now = new Date()) {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: ANALYTICS_TZ }).format(now);
}

function shiftDays(isoDate, days) {
  // Plain calendar math in UTC so no timezone or DST can move the day.
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Request body for a reset endpoint, or null when the custom range is unusable
 * (no dates at all, or an end before the start). An empty object means "delete everything".
 * `target` is what the endpoint narrows by besides dates ({ loteo_ids } or { scope }).
 */
export function buildResetFilter({ target = {}, period = 'all', from = '', to = '' }, now = new Date()) {
  const filter = { ...target };

  if (period === 'custom') {
    if (!from && !to) return null;
    if (from && to && from > to) return null;
    if (from) filter.date_from = from;
    if (to) filter.date_to = to;
  } else if (period !== 'all') {
    // "Últimos 7 días" counts today, like the period pills in Análisis.
    const today = todayInAnalyticsTz(now);
    filter.date_from = shiftDays(today, 1 - Number(period));
    filter.date_to = today;
  }
  return filter;
}

/** True when the filter covers everything: no target and every day. */
export function isFullReset(filter) {
  return Boolean(filter) && Object.keys(filter).length === 0;
}
