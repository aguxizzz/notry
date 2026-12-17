import assert from 'node:assert/strict';
import test from 'node:test';

import {
  cheapestOption, computeSimulation, consultationMessage, downPaymentCap, filterLots, filterOptions, formatArs, formatInstallment,
  formatDayMonth, formatUcb, formatUsd, lotBreakdown, lotFacts, maxLotPriceUsd, monthlyRange, visorLotUrl, writingSchedule,
} from './simulator.js';

test('formatea las unidades de la respuesta pública', () => {
  assert.match(formatArs(180_000), /180\.000/);
  assert.equal(formatUcb(12.5), '12,5');
  assert.match(formatUsd(52_000), /^US\$\s52\.000$/);
});

// Mismo escenario que tests/test_public_simulator.py en notry-back: cemento a
// $12.000/bolsa, dólar a $1.000, lote de USD 12.000 (= 1.000 UCB).
const project = {
  cementRateArs: 12_000,
  usdRateArs: 1_000,
  writingThresholdPercent: 10,
  plans: [
    { id: '120', installments: 100, years: 10 },
    { id: '144', installments: 50, years: 12 },
  ],
  lots: [{ id: 'lote-07', name: 'Lote 07', sector: 'Bosque', area: 652, listPriceUsd: 12_000 }],
};

test('un lote es compatible cuando la cuota entra en la capacidad mensual', () => {
  const result = computeSimulation(project, { monthlyArs: 180_000, downPaymentArs: 0, planId: '120' });
  assert.equal(result.monthlyUcb, 15);
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0].totalUcb, 1000);
  assert.equal(result.candidates[0].installmentUcb, 10);
  assert.equal(result.candidates[0].installmentArs, 120_000);
  assert.equal(result.candidates[0].writingThresholdUcb, 100);
});

test('un plazo más corto excluye la oferta si supera la capacidad mensual', () => {
  const result = computeSimulation(project, { monthlyArs: 180_000, downPaymentArs: 0, planId: '144' });
  assert.equal(result.candidates.length, 0);
});

test('el anticipo reduce la cuota financiada', () => {
  const result = computeSimulation(project, { monthlyArs: 180_000, downPaymentArs: 2_400_000, planId: '120' });
  assert.equal(result.downPaymentUcb, 200);
  assert.equal(result.candidates[0].installmentUcb, 8);
});

// Two lots on the same rates: 1.000 and 2.000 UCB.
const twoLots = {
  ...project,
  name: 'Paseo Berlín',
  lots: [
    { id: 'a', name: 'Lote 1', sector: 'Mitte', area: 400, listPriceUsd: 12_000 },
    { id: 'b', name: 'Lote 2', sector: 'Linden', area: null, listPriceUsd: 24_000 },
  ],
};

test('el tope del slider es la cuota del lote más caro en el plazo más corto, redondeada', () => {
  // $24.000.000 / 50 cuotas = $480.000 → redondeado a $500.000.
  assert.deepEqual(monthlyRange(twoLots), { min: 0, max: 500_000, step: 10_000 });
});

test('el slider no queda en 0..0 sin lotes ni plazos', () => {
  assert.equal(monthlyRange({ ...twoLots, lots: [], plans: [] }).max, 50_000);
});

test('el anticipo tiene como tope el precio del lote más caro', () => {
  assert.equal(downPaymentCap(twoLots), 24_000_000);
  assert.equal(downPaymentCap({ ...twoLots, lots: [] }), 0);
});

test('la opción más barata trae la cuota justa para alcanzarla', () => {
  const option = cheapestOption(twoLots, { downPaymentArs: 0, planId: '120' });
  assert.equal(option.lot.id, 'a');
  assert.equal(option.monthlyArs, 120_000);
  assert.equal(cheapestOption(twoLots, { downPaymentArs: 0, planId: 'no-existe' }), null);
});

test('los filtros vacíos no filtran y un lote sin superficie no pasa un mínimo', () => {
  assert.equal(filterLots(twoLots.lots, {}).length, 2);
  assert.deepEqual(filterLots(twoLots.lots, { sector: 'Linden' }).map((lot) => lot.id), ['b']);
  assert.deepEqual(filterLots(twoLots.lots, { minArea: 300 }).map((lot) => lot.id), ['a']);
  assert.deepEqual(filterLots(twoLots.lots, { maxPriceUsd: 20_000 }).map((lot) => lot.id), ['a']);
});

test('las opciones de filtro salen de los datos y redondean', () => {
  // Las superficies de Paseo Berlín, más lotes sin superficie y todos a USD 1 (precio provisorio).
  const areas = [...Array(5).fill(620.92), ...Array(5).fill(627), ...Array(9).fill(650), ...Array(27).fill(788.63), null, null];
  const lots = areas.map((area, i) => ({ sector: i % 2 ? 'Mitte' : 'Linden', area, listPriceUsd: 1 }));
  const options = filterOptions(lots);
  assert.deepEqual(options.sectors, ['Linden', 'Mitte']);
  assert.deepEqual(options.minAreas, [650, 775]);
  // Todos al mismo precio: el filtro no cambiaría nada.
  assert.deepEqual(options.maxPricesUsd, []);
});

test('un solo sector o precios distintos', () => {
  const lots = [12_000, 18_500, 21_000, 27_300, 40_000].map((listPriceUsd) => ({ sector: 'Bosque', area: null, listPriceUsd }));
  const options = filterOptions(lots);
  assert.deepEqual(options.sectors, []);
  assert.deepEqual(options.minAreas, []);
  // Paso de 5.000 para un rango de 28.000; cada tope deja lotes afuera y adentro.
  assert.deepEqual(options.maxPricesUsd, [15_000, 20_000, 25_000]);
  assert.deepEqual(filterOptions([]), { sectors: [], minAreas: [], maxPricesUsd: [] });
});

test('los datos del lote omiten lo que falta', () => {
  assert.equal(lotFacts({ sector: 'Mitte', area: 650 }), 'Mitte · 650 m²');
  assert.equal(lotFacts({ sector: null, area: 788.63 }), '788.6 m²');
  assert.equal(lotFacts({ sector: 'Linden', area: null }), 'Linden');
  // "Manzana D" cargado entero queda como el código.
  assert.equal(lotFacts({ sector: 'Linden', manzana: 'Manzana D', area: 627 }), 'Linden · Mz. D · 627 m²');
});

test('la escrituración cae el día 1 del mes en que se alcanza el umbral', () => {
  // Umbral 100 UCB, cuota 10 UCB → 10 meses. El 31 de enero no debe saltar a marzo.
  const lot = { writingThresholdUcb: 100, installmentUcb: 10 };
  const { months, date } = writingSchedule(lot, 0, new Date(2026, 0, 31));
  assert.equal(months, 10);
  assert.deepEqual([date.getFullYear(), date.getMonth(), date.getDate()], [2026, 10, 1]);
});

test('con el umbral cubierto o pago de contado no hay fecha por esperar', () => {
  assert.deepEqual(writingSchedule({ writingThresholdUcb: 100, installmentUcb: 10 }, 150), { months: 0, date: null });
  assert.deepEqual(writingSchedule({ writingThresholdUcb: 100, installmentUcb: 0 }, 50), { months: 0, date: null });
});

test('el mensaje de consulta resume la simulación', () => {
  const [lot] = computeSimulation(twoLots, { monthlyArs: 500_000, downPaymentArs: 0, planId: '120' }).candidates.slice(-1);
  const message = consultationMessage(twoLots, lot, { downPaymentArs: 0, plan: twoLots.plans[0] });
  assert.match(message, /Lote 1 de Mitte, Paseo Berlín \(400 m²\)/);
  assert.match(message, /100 cuotas de 10 UCB/);
});

test('si el anticipo cubre el lote, el mensaje habla de contado por el precio, no por el anticipo', () => {
  const [lot] = computeSimulation(twoLots, { monthlyArs: 0, downPaymentArs: 20_000_000, planId: '120' }).candidates;
  const message = consultationMessage(twoLots, lot, { downPaymentArs: 20_000_000, plan: twoLots.plans[0] });
  assert.match(message, /pago de contado por \$\s12\.000\.000/);
});

test('el precio máximo suma anticipo y todas las cuotas, en dólares de hoy', () => {
  // $180.000 × 100 cuotas + $2.000.000 = $20.000.000 → USD 20.000.
  assert.equal(maxLotPriceUsd(twoLots, { monthlyArs: 180_000, downPaymentArs: 2_000_000, planId: '120' }), 20_000);
  assert.equal(maxLotPriceUsd(twoLots, { monthlyArs: 180_000, downPaymentArs: 0, planId: 'no-existe' }), 0);
});

test('la cuota de la etiqueta dice Contado cuando el anticipo cubre el lote', () => {
  assert.match(formatInstallment({ installmentArs: 120_000 }), /120\.000/);
  assert.equal(formatInstallment({ installmentArs: 0 }), 'Contado');
});

test('el detalle descuenta el anticipo del lote y deja el saldo en UCB', () => {
  // Lote de $12.000.000 (1.000 UCB) con $1.200.000 de anticipo: quedan 900 UCB.
  const [lot] = computeSimulation(project, { monthlyArs: 180_000, downPaymentArs: 1_200_000, planId: '120' }).candidates;
  const breakdown = lotBreakdown(project, lot, 1_200_000);
  assert.equal(breakdown.priceArs, 12_000_000);
  assert.equal(breakdown.appliedArs, 1_200_000);
  assert.equal(breakdown.balanceUcb, 900);
  assert.equal(breakdown.leftoverArs, 0);
  assert.equal(breakdown.cash, false);
});

test('si el anticipo pasa el precio, se aplica solo el precio y sobra el resto', () => {
  const [lot] = computeSimulation(project, { monthlyArs: 0, downPaymentArs: 15_000_000, planId: '120' }).candidates;
  const breakdown = lotBreakdown(project, lot, 15_000_000);
  assert.equal(breakdown.appliedArs, 12_000_000);
  assert.equal(breakdown.balanceUcb, 0);
  assert.equal(breakdown.leftoverArs, 3_000_000);
  assert.equal(breakdown.cash, true);
});

test('la fecha de la consulta se escribe con día y mes', () => {
  assert.equal(formatDayMonth(new Date(2026, 11, 15)), '15 de diciembre');
});

test('el link al visor abre el lote y resalta los demás en presupuesto', () => {
  const url = new URL(visorLotUrl({ visorUrl: 'https://visor.test', apiBase: 'https://api.test/v1', loteoId: 'g1', lotId: 'l2', recommendedIds: ['l1', 'l2'] }));
  assert.equal(url.origin, 'https://visor.test');
  assert.equal(url.searchParams.get('data'), 'https://api.test/v1/loteos/g1/group_visor_data');
  assert.equal(url.searchParams.get('lote'), 'l2');
  assert.equal(url.searchParams.get('recommended'), 'l1,l2');
  assert.equal(visorLotUrl({ visorUrl: 'https://visor.test', apiBase: 'a', loteoId: 'g', lotId: 'l' }).includes('recommended'), false);
});
