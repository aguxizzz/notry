// The buyer's choices (budget, term, picked lot, view, list filters) as a reducer, plus how they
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
  // Not in the URL, so shared links stay short.
  filters: {},
};

// Spanish names, like `?lote=` in the visor: buyers see and share these links.
const PARAMS = { monthlyArs: 'cuota', downPaymentArs: 'anticipo', planId: 'plazo', lotId: 'lote', view: 'vista' };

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
  };
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/**
 * The state checked against the project: amounts clamped to what the inputs allow, an unknown
 * plan replaced by the first one and an unknown lot dropped. Derived on every render instead of
 * written back into the state, so a stale link never needs a "fix the state" effect.
 */
export function resolveSelection(project, state) {
  const range = monthlyRange(project);
  const plan = project.plans.find((item) => item.id === state.planId) ?? project.plans[0] ?? null;
  return {
    monthlyArs: clamp(state.monthlyArs, range.min, range.max),
    downPaymentArs: clamp(state.downPaymentArs, 0, downPaymentCap(project)),
    planId: plan?.id ?? null,
    lotId: project.lots.some((lot) => lot.id === state.lotId) ? state.lotId : null,
    view: state.view,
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
  for (const key of ['planId', 'lotId']) {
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
    case 'setView':
      return VIEWS.includes(action.view) ? { ...state, view: action.view } : state;
    case 'setFilters':
      // Empty selects come as '': dropping them keeps "how many filters are on" a simple count.
      return { ...state, filters: Object.fromEntries(Object.entries(action.filters).filter(([, value]) => value)) };
    default:
      throw new Error(`Unknown simulator action: ${action.type}`);
  }
}
