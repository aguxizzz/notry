// Pure money math and formatting for the simulator: everything the UI derives from the
// project config and the buyer's choices. No React and no window, so node --test runs it.
import { fmtArea } from '../../visor/src/lotData.js';
import { manzanaCode } from '../../visor/src/loteLabels.js';
import { LANG, LOCALE, t } from './i18n.js';

// es-AR writes "$ 1.234" for pesos and "US$ 12.000" for dollars, which reads right in Argentina.
// Elsewhere "$" means dollars (and en-US writes USD as a bare "$"), so the codes go instead: "ARS 1,234".
const currencyDisplay = LANG === 'es' ? 'symbol' : 'code';
// Share the formatters across all lots. The map and list can show hundreds of amounts at once.
const arsFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency', currency: 'ARS', currencyDisplay, maximumFractionDigits: 0,
});
const ucbFormatter = new Intl.NumberFormat(LOCALE, {
  maximumFractionDigits: 1, minimumFractionDigits: 0,
});
const usdFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency', currency: 'USD', currencyDisplay, maximumFractionDigits: 0,
});

export function formatArs(value) {
  return arsFormatter.format(value);
}

export function formatUcb(value) {
  return ucbFormatter.format(value);
}

export function formatUsd(value) {
  return usdFormatter.format(value);
}

/** A candidate's installment in today's pesos, or "Contado" when the down payment covers the lot. */
export function formatInstallment(lot) {
  return lot.installmentArs ? formatArs(lot.installmentArs) : t.cash;
}

/** "15 de diciembre": when a consultation was sent. */
export function formatDayMonth(date) {
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long' }).format(date);
}

export function formatMonthYear(date) {
  const text = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' }).format(date);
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
 * "Mitte · Mz. D · 650 m²": what the card and the list show under the lot name, skipping what's
 * missing. The manzana is what tells apart two lots with the same name.
 */
export function lotFacts(lot) {
  const block = manzanaCode(lot.manzana);
  return [lot.sector, block ? t.block(block) : null, lot.area != null ? fmtArea(lot.area) : null].filter(Boolean).join(' · ');
}

// Round steps for the filter thresholds, so options read "650 m²" or "US$ 25.000", not 643,2.
const NICE_STEPS = [1, 5, 10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000];

/**
 * Up to three round values at the quartiles of `values`, floored to a step that fits their spread.
 * Missing values are skipped; fewer than two known values give no thresholds.
 */
function quartileThresholds(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length < 2) return [];
  const spread = sorted.at(-1) - sorted[0];
  const step = NICE_STEPS.find((item) => item >= spread / 8) ?? NICE_STEPS.at(-1);
  const picks = [0.25, 0.5, 0.75].map((q) => Math.floor(sorted[Math.floor(q * (sorted.length - 1))] / step) * step);
  return [...new Set(picks)];
}

/**
 * Choices for the list filters, taken from every lot of the project (not only the ones in budget,
 * so they don't shift under the slider). An empty array means that filter isn't worth showing:
 * one sector, or every lot with the same area or price.
 */
export function filterOptions(lots) {
  const sectors = [...new Set(lots.map((lot) => lot.sector).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const areas = lots.map((lot) => lot.area).filter((area) => area != null);
  const prices = lots.map((lot) => lot.listPriceUsd).filter((price) => price != null);
  const smallest = Math.min(...areas);
  const cheapestPrice = Math.min(...prices);
  const priciest = Math.max(...prices);
  return {
    sectors: sectors.length > 1 ? sectors : [],
    // Each threshold has to leave some lots out and some in, or picking it changes nothing.
    minAreas: quartileThresholds(areas).filter((area) => area > smallest),
    maxPricesUsd: quartileThresholds(prices).filter((price) => price >= cheapestPrice && price < priciest),
  };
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

/**
 * Numbers behind the lot detail: today's price in pesos, how much of the down payment it takes
 * (never more than the price), what's left to pay in UCB and the down payment left over.
 * `cash` is true when the down payment covers the whole lot.
 */
export function lotBreakdown(project, lot, downPaymentArs) {
  const priceArs = lotPriceArs(project, lot);
  const appliedArs = Math.min(priceArs, downPaymentArs);
  return {
    priceArs,
    appliedArs,
    balanceUcb: Math.max(0, lot.totalUcb - appliedArs / project.cementRateArs),
    leftoverArs: downPaymentArs - appliedArs,
    cash: !lot.installmentArs,
  };
}

/** Message the buyer sends to the sales team (WhatsApp or copied), with what they simulated. */
export function consultationMessage(project, lot, { downPaymentArs, plan }) {
  const { appliedArs } = lotBreakdown(project, lot, downPaymentArs);
  const place = [lot.sector, project.name].filter(Boolean).join(', ');
  const area = lot.area ? ` (${lot.area} m²)` : '';
  // `cash` set means a cash purchase; the installment parts are left out of the sentence then.
  return t.consultation.message(lot.installmentUcb
    ? { lot: lot.name, place, area, down: formatArs(appliedArs), installments: plan.installments, ucb: formatUcb(lot.installmentUcb), today: formatArs(lot.installmentArs) }
    : { lot: lot.name, place, area, cash: formatArs(appliedArs) });
}

/**
 * Link to the 360 viewer that opens on `lotId`, with the rest of the lots in budget
 * highlighted (?recommended=). The viewer picks the stage that holds the lot.
 */
export function visorLotUrl({ visorUrl, apiBase, loteoId, lotId, recommendedIds = [], lang = 'es' }) {
  const url = new URL(`${visorUrl}/`);
  // The whole group (every stage), not one loteo: the lot may live in any of them.
  url.searchParams.set('data', `${apiBase}/loteos/${loteoId}/group_visor_data`);
  url.searchParams.set('lote', lotId);
  if (recommendedIds.length) url.searchParams.set('recommended', recommendedIds.join(','));
  // The buyer keeps their language in the visor. Spanish is its default, so it needs no param.
  if (lang !== 'es') url.searchParams.set('lang', lang);
  return url.toString();
}
