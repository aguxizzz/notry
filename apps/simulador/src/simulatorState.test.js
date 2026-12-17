// Tests for the buyer's state and its round trip through the query string.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_STATE, hasSimulation, parseSimulatorSearch, resolveSelection, simulatorReducer, toSimulatorSearch,
} from './simulatorState.js';

const project = {
  usdRateArs: 1_000,
  plans: [{ id: '120', installments: 100 }, { id: '60', installments: 50 }],
  // Priciest lot: $24.000.000 → slider up to $500.000.
  lots: [{ id: 'a', listPriceUsd: 12_000 }, { id: 'b', listPriceUsd: 24_000 }],
};

test('lee la simulación de la URL', () => {
  const state = parseSimulatorSearch('?cuota=250000&anticipo=1000000&plazo=60&lote=a&vista=lista');
  assert.deepEqual(state, { ...DEFAULT_STATE, monthlyArs: 250_000, downPaymentArs: 1_000_000, planId: '60', lotId: 'a', view: 'lista' });
});

test('valores mal formados vuelven al default', () => {
  const state = parseSimulatorSearch('?cuota=-5&anticipo=abc&vista=mapa');
  assert.equal(state.monthlyArs, DEFAULT_STATE.monthlyArs);
  assert.equal(state.downPaymentArs, DEFAULT_STATE.downPaymentArs);
  assert.equal(state.view, 'plano');
});

test('contra el proyecto: montos al rango, plazo y lote desconocidos descartados', () => {
  const state = parseSimulatorSearch('?cuota=9000000&anticipo=99000000&plazo=999&lote=vendido');
  assert.deepEqual(resolveSelection(project, state), {
    monthlyArs: 500_000, downPaymentArs: 24_000_000, planId: '120', lotId: null, view: 'plano', stage: null,
  });
});

// Two drawn stages; Linden has more lots. A lot without outline doesn't count.
const outline = [[0, 0], [1, 0], [1, 1]];
const staged = {
  ...project,
  lots: [
    { id: 'm1', sector: 'Mitte', listPriceUsd: 12_000, outline },
    { id: 'l1', sector: 'Linden', listPriceUsd: 12_000, outline },
    { id: 'l2', sector: 'Linden', listPriceUsd: 12_000, outline },
    { id: 'x', sector: 'Otra', listPriceUsd: 12_000, outline: null },
  ],
};

test('la etapa: la pedida, si no la del lote elegido, si no la de más lotes', () => {
  assert.equal(resolveSelection(staged, parseSimulatorSearch('?etapa=Mitte')).stage, 'Mitte');
  assert.equal(resolveSelection(staged, parseSimulatorSearch('?lote=m1')).stage, 'Mitte');
  assert.equal(resolveSelection(staged, parseSimulatorSearch('?etapa=Otra')).stage, 'Linden');
});

test('con una sola etapa dibujada no hay etapa', () => {
  const single = { ...staged, lots: staged.lots.filter((lot) => lot.sector !== 'Mitte') };
  assert.equal(resolveSelection(single, parseSimulatorSearch('?etapa=Linden')).stage, null);
});

test('escribe la URL sin pisar parámetros ajenos ni guardar la vista por defecto', () => {
  const selection = { monthlyArs: 180_000, downPaymentArs: 0, planId: '120', lotId: null, view: 'plano', stage: null };
  assert.equal(toSimulatorSearch('?utm_source=ig&lote=viejo', selection), '?utm_source=ig&cuota=180000&anticipo=0&plazo=120');
});

test('ida y vuelta: lo que se escribe se vuelve a leer igual', () => {
  // `staged` tops out at $250.000 a month (its priciest lot is USD 12.000).
  const selection = { monthlyArs: 200_000, downPaymentArs: 500_000, planId: '60', lotId: 'l1', view: 'lista', stage: 'Mitte' };
  const state = parseSimulatorSearch(toSimulatorSearch('', selection));
  assert.deepEqual(resolveSelection(staged, state), selection);
});

test('la intro aparece solo si la URL no trae una simulación', () => {
  assert.equal(hasSimulation(''), false);
  // Params that aren't the simulator's (utm, the visor's) don't count.
  assert.equal(hasSimulation('?utm_source=ig&lote=l1'), false);
  assert.equal(hasSimulation('?cuota=200000&anticipo=0'), true);
});

test('el reducer no deja montos negativos y descarta filtros vacíos', () => {
  assert.equal(simulatorReducer(DEFAULT_STATE, { type: 'setDownPayment', value: -50_000 }).downPaymentArs, 0);
  const state = simulatorReducer(DEFAULT_STATE, { type: 'setFilters', filters: { sector: 'Mitte', minArea: '' } });
  assert.deepEqual(state.filters, { sector: 'Mitte' });
  assert.equal(simulatorReducer(DEFAULT_STATE, { type: 'setView', view: 'mapa' }), DEFAULT_STATE);
});
