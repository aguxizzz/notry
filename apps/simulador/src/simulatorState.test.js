// Tests for the buyer's state and its round trip through the query string.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_STATE, parseSimulatorSearch, resolveSelection, simulatorReducer, toSimulatorSearch,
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
    monthlyArs: 500_000, downPaymentArs: 24_000_000, planId: '120', lotId: null, view: 'plano',
  });
});

test('escribe la URL sin pisar parámetros ajenos ni guardar la vista por defecto', () => {
  const selection = { monthlyArs: 180_000, downPaymentArs: 0, planId: '120', lotId: null, view: 'plano' };
  assert.equal(toSimulatorSearch('?utm_source=ig&lote=viejo', selection), '?utm_source=ig&cuota=180000&anticipo=0&plazo=120');
});

test('ida y vuelta: lo que se escribe se vuelve a leer igual', () => {
  const selection = { monthlyArs: 320_000, downPaymentArs: 500_000, planId: '60', lotId: 'b', view: 'lista' };
  const state = parseSimulatorSearch(toSimulatorSearch('', selection));
  assert.deepEqual(resolveSelection(project, state), selection);
});

test('el reducer no deja montos negativos y descarta filtros vacíos', () => {
  assert.equal(simulatorReducer(DEFAULT_STATE, { type: 'setDownPayment', value: -50_000 }).downPaymentArs, 0);
  const state = simulatorReducer(DEFAULT_STATE, { type: 'setFilters', filters: { sector: 'Mitte', minArea: '' } });
  assert.deepEqual(state.filters, { sector: 'Mitte' });
  assert.equal(simulatorReducer(DEFAULT_STATE, { type: 'setView', view: 'mapa' }), DEFAULT_STATE);
});
