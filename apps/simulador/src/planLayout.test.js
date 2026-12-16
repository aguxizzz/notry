// Tests for the plan's fit, rotation and label placement.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fitPlane, labelsFitAmounts, planLots } from './planLayout.js';

// The prototype's drawing: portrait, 830 × 1245.
const portrait = { width: 830, height: 1245 };

test('en un espacio vertical el plano no gira y queda centrado', () => {
  // Con los márgenes (24 y 12) entra justo a escala 1.
  assert.deepEqual(fitPlane({ width: 854, height: 1257 }, portrait), { width: 830, height: 1245, left: 12, top: 6, angle: 0 });
});

test('en un espacio apaisado gira si gana tamaño', () => {
  const plane = fitPlane({ width: 1000, height: 600 }, portrait);
  assert.equal(plane.angle, 90);
  // Girado, el ancho de la imagen queda vertical en pantalla: lo limita el alto, (600 - 12) / 830.
  assert.equal(Math.round(plane.width), 588);
  assert.equal(Math.round(plane.left), 206);
});

test('el celular fija la orientación aunque el espacio sea casi cuadrado', () => {
  assert.equal(fitPlane({ width: 400, height: 380 }, portrait, { landscape: false }).angle, 0);
  assert.equal(fitPlane({ width: 400, height: 380 }, portrait, { landscape: true }).angle, 90);
});

test('un plano casi cuadrado no gira nunca', () => {
  assert.equal(fitPlane({ width: 1000, height: 300 }, { width: 1000, height: 960 }).angle, 0);
});

const square = [[0.1, 0.1], [0.3, 0.1], [0.3, 0.2], [0.1, 0.2]];

test('solo van al plano los lotes con contorno, con su etiqueta adentro', () => {
  const lots = planLots([
    { id: 'a', name: 'Lote 12', outline: square },
    { id: 'b', name: 'Lote 13', outline: null },
    { id: 'c', name: 'Lote 14', outline: [[0, 0], [1, 1]] },
  ]);
  assert.deepEqual(lots.map((lot) => lot.id), ['a']);
  assert.deepEqual(lots[0].label.map((v) => Number(v.toFixed(6))), [0.2, 0.15]);
  assert.equal(lots[0].shortName, '12');
});

test('las etiquetas muestran la cuota solo si el lote típico tiene lugar', () => {
  const lots = planLots([{ id: 'a', name: 'Lote 1', outline: square }]);
  // El lote mide 0,2 del ancho: con 400 px son 80 px (entra), con 300 px son 60 (no entra).
  assert.equal(labelsFitAmounts(lots, { width: 400, height: 600, angle: 0 }), true);
  assert.equal(labelsFitAmounts(lots, { width: 300, height: 600, angle: 0 }), false);
  // Girado, en pantalla manda el alto del lote: 0,1 × 600 = 60 px.
  assert.equal(labelsFitAmounts(lots, { width: 400, height: 600, angle: 90 }), false);
});
