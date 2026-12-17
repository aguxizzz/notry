// The buyer's choices (budget, term, picked lot, view, plan stage, list filters) as a reducer, plus how they
// travel in the query string so a reload or a shared link reopens the same simulation.
// Pure: useSimulatorState wires it to React and window.history.

import { downPaymentCap, monthlyRange } from './simulator.js';

export const VIEWS = ['plano', 'lista'];

export const DEFAULT_STATE = {
  monthlyArs: 180_000,
  downPaymentArs: 0,
  // Null means "the project's first plan", which is only known once the config arrives.
  planId: null,
  lotId: null,
  view: 'plano',
  // Stage the plan zooms on (a lot's `sector`). Null: picked in resolveSelection.
  stage: null,
  // Not in the URL, so shared links stay short.
  filters: {},
};

// Spanish names, like `?lote=` in the visor: buyers see and share these links.
const PARAMS = { monthlyArs: 'cuota', downPaymentArs: 'anticipo', planId: 'plazo', lotId: 'lote', view: 'vista', stage: 'etapa' };

function parseAmount(raw) {
  if (raw == null || !/^\d+$/.test(raw)) return null;
  return Number(raw);
}

/**
 * Reads the simulation from a query string. Anything missing or malformed falls back to the
 * default; whether an amount, plan or lot exists in the project is checked later, in resolveSelection.
 */
export function parseSimulatorSearch(search) {
  const params = new URLSearchParams(search);
  const view = params.get(PARAMS.view);
  return {
    ...DEFAULT_STATE,
    monthlyArs: parseAmount(params.get(PARAMS.monthlyArs)) ?? DEFAULT_STATE.monthlyArs,
    downPaymentArs: parseAmount(params.get(PARAMS.downPaymentArs)) ?? DEFAULT_STATE.downPaymentArs,
    planId: params.get(PARAMS.planId) || null,
    lotId: params.get(PARAMS.lotId) || null,
    view: VIEWS.includes(view) ? view : DEFAULT_STATE.view,
    stage: params.get(PARAMS.stage) || null,
  };
}

/**
 * Whether the query string already carries a simulation (a shared link, a reload). Without one the
 * buyer starts on the intro, which asks for the budget before showing the plan.
 */
export function hasSimulation(search) {
  return new URLSearchParams(search).has(PARAMS.monthlyArs);
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/**
 * Stage the plan zooms on: the one asked for if it's drawn, else the picked lot's, else the one
 * with the most drawn lots. Null with fewer than two drawn stages (nothing to pick from).
 * Same rule as planStages: a lot counts when it has a sector and an outline.
 */
function resolveStage(lots, stage, lotId) {
  const counts = new Map();
  for (const lot of lots) {
    if (lot.sector && lot.outline?.length >= 3) counts.set(lot.sector, (counts.get(lot.sector) ?? 0) + 1);
  }
  if (counts.size < 2) return null;
  if (counts.has(stage)) return stage;
  const lotStage = lots.find((lot) => lot.id === lotId)?.sector;
  if (counts.has(lotStage)) return lotStage;
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}

/**
 * The state checked against the project: amounts clamped to what the inputs allow, an unknown
 * plan replaced by the first one, an unknown lot dropped and the plan's stage picked.
 * Derived on every render instead of written back into the state, so a stale link never needs a
 * "fix the state" effect.
 */
export function resolveSelection(project, state) {
  const range = monthlyRange(project);
  const plan = project.plans.find((item) => item.id === state.planId) ?? project.plans[0] ?? null;
  const lotId = project.lots.some((lot) => lot.id === state.lotId) ? state.lotId : null;
  return {
    monthlyArs: clamp(state.monthlyArs, range.min, range.max),
    downPaymentArs: clamp(state.downPaymentArs, 0, downPaymentCap(project)),
    planId: plan?.id ?? null,
    lotId,
    view: state.view,
    stage: resolveStage(project.lots, state.stage, lotId),
  };
}

/**
 * Query string for a resolved selection. Keeps params that aren't the simulator's (utm tags,
 * the visor's) and leaves out the defaults that need no saving. Returns '' or '?…'.
 */
export function toSimulatorSearch(currentSearch, selection) {
  const params = new URLSearchParams(currentSearch);
  params.set(PARAMS.monthlyArs, String(Math.round(selection.monthlyArs)));
  params.set(PARAMS.downPaymentArs, String(Math.round(selection.downPaymentArs)));
  for (const key of ['planId', 'lotId', 'stage']) {
    if (selection[key]) params.set(PARAMS[key], selection[key]);
    else params.delete(PARAMS[key]);
  }
  if (selection.view === DEFAULT_STATE.view) params.delete(PARAMS.view);
  else params.set(PARAMS.view, selection.view);
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function simulatorReducer(state, action) {
  switch (action.type) {
    case 'setMonthly':
      return { ...state, monthlyArs: Math.max(0, action.value) };
    case 'setDownPayment':
      return { ...state, downPaymentArs: Math.max(0, action.value) };
    case 'setPlan':
      return { ...state, planId: action.planId };
    case 'selectLot':
      return { ...state, lotId: action.lotId };
    case 'setStage':
      return { ...state, stage: action.stage };
    case 'setView':
      return VIEWS.includes(action.view) ? { ...state, view: action.view } : state;
    case 'setFilters':
      // Empty selects come as '': dropping them keeps "how many filters are on" a simple count.
      return { ...state, filters: Object.fromEntries(Object.entries(action.filters).filter(([, value]) => value)) };
    default:
      throw new Error(`Unknown simulator action: ${action.type}`);
  }
}
