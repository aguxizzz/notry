// Pure money math and formatting for the simulator: everything the UI derives from the
// project config and the buyer's choices. No React and no window, so node --test runs it.

export function formatArs(value) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: 'ARS', maximumFractionDigits: 0,
  }).format(value);
}

export function formatUcb(value) {
  return new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 1, minimumFractionDigits: 0,
  }).format(value);
}

// es-AR writes "US$ 12.000": a bare "$12,000" reads as pesos next to the ARS installments.
export function formatUsd(value) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: 'USD', maximumFractionDigits: 0,
  }).format(value);
}

/** A candidate's installment in today's pesos, or "Contado" when the down payment covers the lot. */
export function formatInstallment(lot) {
  return lot.installmentArs ? formatArs(lot.installmentArs) : 'Contado';
}

export function formatMonthYear(date) {
  const text = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Espeja la fórmula de POST /public/projects/{id}/simulator (app/api/v1/public.py
// en notry-back) para poder recalcular en el cliente sin volver a golpear el server.
export function computeSimulation(project, { monthlyArs, downPaymentArs, planId }) {
  const plan = project.plans.find((item) => item.id === planId) ?? null;
  const monthlyUcb = monthlyArs / project.cementRateArs;
  const downPaymentUcb = downPaymentArs / project.cementRateArs;
  if (!plan) return { plan, monthlyUcb, downPaymentUcb, candidates: [] };

  const candidates = project.lots
    .map((lot) => {
      const totalUcb = (lot.listPriceUsd * project.usdRateArs) / project.cementRateArs;
      const financedUcb = Math.max(totalUcb - downPaymentUcb, 0);
      const installmentUcb = financedUcb / plan.installments;
      // Pesos at today's cement price: only a reference, each due date uses that month's price.
      const installmentArs = installmentUcb * project.cementRateArs;
      return { ...lot, totalUcb, installmentUcb, installmentArs, writingThresholdUcb: (totalUcb * project.writingThresholdPercent) / 100 };
    })
    .filter((lot) => lot.installmentUcb <= monthlyUcb)
    .sort((a, b) => b.listPriceUsd - a.listPriceUsd);

  return { plan, monthlyUcb, downPaymentUcb, candidates };
}

const MONTHLY_STEP = 10_000;
// The slider ceiling is rounded up to this, so its label reads as a round amount.
const MONTHLY_CEILING_ROUNDING = 50_000;

export function lotPriceArs(project, lot) {
  return lot.listPriceUsd * project.usdRateArs;
}

/**
 * Bounds of the monthly slider: from $0 (cash buyers) to what the priciest lot costs per month
 * on the shortest plan without a down payment. It ignores the chosen plan on purpose, so the
 * ceiling stays put when the buyer switches terms.
 */
export function monthlyRange(project) {
  const shortest = Math.min(...project.plans.map((plan) => plan.installments));
  const priciest = Math.max(0, ...project.lots.map((lot) => lotPriceArs(project, lot)));
  const ceiling = shortest > 0 && Number.isFinite(shortest)
    ? Math.ceil(priciest / shortest / MONTHLY_CEILING_ROUNDING) * MONTHLY_CEILING_ROUNDING
    : 0;
  // Never collapse to a 0..0 slider, even for a project without lots or plans.
  return { min: 0, max: Math.max(ceiling, MONTHLY_CEILING_ROUNDING), step: MONTHLY_STEP };
}

/**
 * Most a lot can cost in USD for this budget: down payment plus every installment, at today's
 * rates. It doesn't look at the inventory, so it reads the same whether or not a lot fits.
 */
export function maxLotPriceUsd(project, { monthlyArs, downPaymentArs, planId }) {
  const plan = project.plans.find((item) => item.id === planId);
  if (!plan) return 0;
  return (monthlyArs * plan.installments + downPaymentArs) / project.usdRateArs;
}

/** A down payment above the priciest lot buys nothing more, so the input stops there. */
export function downPaymentCap(project) {
  return Math.max(0, ...project.lots.map((lot) => lotPriceArs(project, lot)));
}

/**
 * Cheapest lot on the chosen plan and down payment, with the monthly amount that reaches it.
 * Shown when the budget fits no lot. Null when there are no lots or the plan doesn't exist.
 */
export function cheapestOption(project, { downPaymentArs, planId }) {
  // An unlimited budget lists every lot; candidates are sorted by descending price.
  const { candidates } = computeSimulation(project, { monthlyArs: Infinity, downPaymentArs, planId });
  const lot = candidates.at(-1);
  return lot ? { lot, monthlyArs: Math.ceil(lot.installmentArs) } : null;
}

/**
 * List filters: `sector`, `minArea` (m²) and `maxPriceUsd`. Empty values don't filter.
 * A lot without a known area never passes a minimum-area filter.
 */
export function filterLots(lots, { sector, minArea, maxPriceUsd } = {}) {
  return lots.filter((lot) => (!sector || lot.sector === sector)
    && (!minArea || (lot.area != null && lot.area >= minArea))
    && (!maxPriceUsd || lot.listPriceUsd <= maxPriceUsd));
}

/**
 * When the buyer reaches the writing threshold with this candidate: `months` from now and the
 * month it happens (`date`, null if it's already reached). A cash purchase reaches it on day one.
 */
export function writingSchedule(lot, downPaymentUcb, today = new Date()) {
  const remainingUcb = Math.max(0, lot.writingThresholdUcb - downPaymentUcb);
  const months = remainingUcb && lot.installmentUcb ? Math.ceil(remainingUcb / lot.installmentUcb) : 0;
  if (!months) return { months: 0, date: null };
  // Day 1 first: adding months to the 31st would skip into the next month.
  const date = new Date(today.getFullYear(), today.getMonth() + months, 1);
  return { months, date };
}

/** Message the buyer sends to the sales team (WhatsApp or copied), with what they simulated. */
export function consultationMessage(project, lot, { downPaymentArs, plan }) {
  const appliedArs = Math.min(lotPriceArs(project, lot), downPaymentArs);
  const place = [lot.sector, project.name].filter(Boolean).join(', ');
  const area = lot.area ? ` (${lot.area} m²)` : '';
  const payment = lot.installmentUcb
    ? `un anticipo de ${formatArs(appliedArs)} y ${plan.installments} cuotas de ${formatUcb(lot.installmentUcb)} UCB (${formatArs(lot.installmentArs)} a valores de hoy)`
    : `un pago de contado por ${formatArs(appliedArs)}`;
  return `Hola, me interesa el ${lot.name} de ${place}${area}. Simulé ${payment}. ¿Me confirmarían disponibilidad y condiciones?`;
}
