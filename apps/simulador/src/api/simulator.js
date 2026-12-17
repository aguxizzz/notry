// Same split as the other apps: `npm run dev` hits production, `npm run dev:local` sets the env var to the local back.
export const API_BASE = (import.meta.env.VITE_NOTRY_API_BASE || 'https://notry-back.vercel.app/api/v1').replace(/\/$/, '');
export const VISOR_URL = (import.meta.env.VITE_NOTRY_VISOR_URL || 'https://notry-visor.vercel.app').replace(/\/$/, '');

// The back sends Decimals as strings. Number(null) would be 0, so a missing value stays null.
function toNumber(value) {
  if (value == null) return null;
  return typeof value === 'number' ? value : Number(value);
}

function toProjectConfig(data) {
  return {
    id: data.project_id,
    name: data.project_name,
    cementRateArs: toNumber(data.rate_ars_per_ucb),
    usdRateArs: toNumber(data.rate_ars_per_usd),
    viewerLoteoId: data.viewer_loteo_id,
    writingThresholdPercent: toNumber(data.writing_threshold_percent),
    // One drawing for the whole project: every stage of the loteo shares it.
    planImageUrl: data.plan_image_url ?? null,
    // The project's own logo for the header. Null: the header shows the name as text.
    logoUrl: data.logo_url ?? null,
    whatsappPhone: data.whatsapp_phone ?? null,
    hideContactForm: Boolean(data.hide_contact_form),
    plans: (data.plans || []).map((plan) => ({
      id: String(plan.id),
      installments: toNumber(plan.installments),
      years: toNumber(plan.years),
    })),
    lots: (data.lots || []).map((lot) => ({
      id: lot.id,
      name: lot.name,
      sector: lot.sector,
      // Lot numbers repeat across manzanas: these tell "Lote 4" of C from "Lote 4" of D.
      manzana: lot.manzana ?? null,
      badgeLabel: lot.badge_label ?? null,
      area: toNumber(lot.area_m2),
      listPriceUsd: toNumber(lot.list_price_usd),
      // [[x, y], ...] normalized 0..1 over planImageUrl. Null: the lot only shows in the list.
      outline: lot.blueprint_coordinates ?? null,
    })),
  };
}

/**
 * Fetch wrapper that throws an Error carrying the HTTP `status`, so the query client can skip
 * retries on 4xx. `fallbackMessage` is the copy when the back sends no readable detail or the
 * request never got an answer (offline): then the error has no `status`.
 */
async function request(path, { fallbackMessage = 'No pudimos consultar el simulador.', ...options } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: { 'Content-Type': 'application/json', ...options.headers },
      ...options,
    });
  } catch (error) {
    // An aborted query isn't an error to show: TanStack Query expects the AbortError as is.
    if (error.name === 'AbortError') throw error;
    throw new Error(fallbackMessage);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    // FastAPI validation errors (422) send `detail` as a list: only a string is readable copy.
    const message = typeof data?.detail === 'string' ? data.detail : fallbackMessage;
    throw Object.assign(new Error(message), { status: response.status });
  }
  return data;
}

export async function fetchSimulatorConfig(projectId, options) {
  const data = await request(`/public/projects/${projectId}/simulator`, options);
  return toProjectConfig(data);
}

export async function fetchSimulatorConfigBySlug(slug, options) {
  const data = await request(`/public/projects/by-slug/${slug}/simulator`, options);
  return toProjectConfig(data);
}

/**
 * Sends the buyer's consultation: the back creates a prospect with origin `simulator` and writes
 * the simulation into its notes, recalculated from these inputs (never from copy we send).
 * A 404 or 409 means the lot is gone or no longer available.
 */
export async function submitConsultation({ lotId, name, phone, simulation }) {
  return request('/public/pre-qualification', {
    method: 'POST',
    fallbackMessage: 'No pudimos enviar tu consulta. Revisá tu conexión e intentá de nuevo.',
    body: JSON.stringify({
      lote_id: lotId,
      name,
      phone,
      origin: 'simulator',
      simulation: {
        plan_id: simulation.planId,
        monthly_ars: simulation.monthlyArs,
        down_payment_ars: simulation.downPaymentArs,
      },
    }),
  });
}
