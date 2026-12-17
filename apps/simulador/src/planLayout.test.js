// Tests for the plan's fit, rotation and label placement.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fitPlane, labelsFitAmounts, planLots, planStages } from './planLayout.js';

// The prototype's drawing: portrait, 830 × 1245.
const portrait = { width: 830, height: 1245 };

test('en un espacio vertical el plano no gira y queda centrado', () => {
  // Con los márgenes (24 y 12) entra justo a escala 1.
  assert.deepEqual(fitPlane({ width: 854, height: 1257 }, portrait), {
    width: 830, height: 1245, left: 12, top: 6, angle: 0, originX: 0.5, originY: 0.5,
  });
});

test('con una etapa enfocada entra esa parte y el resto sobra', () => {
  // Un cuarto del dibujo (arriba a la izquierda) en el mismo espacio: el plano crece al doble
  // y el centro de esa parte cae en el centro del espacio.
  const plane = fitPlane({ width: 854, height: 1257 }, portrait, { focus: { x0: 0, y0: 0, x1: 0.5, y1: 0.5 } });
  assert.equal(plane.width, 1660);
  assert.equal(plane.originX, 0.25);
  assert.equal(plane.left, 854 / 2 - 0.25 * 1660);
  assert.equal(plane.angle, 0);
});

test('el giro lo decide la forma de la etapa, no la del dibujo entero', () => {
  // Una franja ancha de un plano vertical gana tamaño sin girar en un espacio apaisado.
  const focus = { x0: 0, y0: 0.4, x1: 1, y1: 0.6 };
  assert.equal(fitPlane({ width: 1000, height: 600 }, portrait, { focus }).angle, 0);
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
  assert.equal(lots[0].chip, '12');
});

test('la chip lleva la manzana o la etiqueta propia del lote', () => {
  const [withBlock, withBadge] = planLots([
    { id: 'a', name: 'Lote 4', manzana: 'C', outline: square },
    { id: 'b', name: 'Lote 4', manzana: 'D', badgeLabel: 'D4-E', outline: square },
  ]);
  assert.equal(withBlock.chip, 'C4');
  assert.equal(withBadge.chip, 'D4-E');
});

test('las etiquetas muestran la cuota solo si el lote típico tiene lugar', () => {
  const lots = planLots([{ id: 'a', name: 'Lote 1', outline: square }]);
  // El lote mide 0,2 del ancho: con 400 px son 80 px (entra), con 300 px son 60 (no entra).
  assert.equal(labelsFitAmounts(lots, { width: 400, height: 600, angle: 0 }), true);
  assert.equal(labelsFitAmounts(lots, { width: 300, height: 600, angle: 0 }), false);
  // Girado, en pantalla manda el alto del lote: 0,1 × 600 = 60 px.
  assert.equal(labelsFitAmounts(lots, { width: 400, height: 600, angle: 90 }), false);
});

test('una manzana de lotes angostos alcanza para pasar a números', () => {
  // Seis lotes anchos (0,2 → 80 px) y cuatro angostos (0,05 → 20 px): la mediana entra, pero
  // las cuotas de la manzana angosta se pisarían.
  const narrow = [[0.1, 0.1], [0.15, 0.1], [0.15, 0.3], [0.1, 0.3]];
  const lots = planLots([
    ...Array.from({ length: 6 }, (_, i) => ({ id: `w${i}`, name: 'Lote 1', outline: square })),
    ...Array.from({ length: 4 }, (_, i) => ({ id: `n${i}`, name: 'Lote 2', outline: narrow })),
  ]);
  assert.equal(labelsFitAmounts(lots, { width: 400, height: 600, angle: 0 }), false);
});

test('las etapas se encuadran con todos sus lotes dibujados y un margen', () => {
  const stages = planStages([
    { id: 'a', sector: 'Mitte', outline: [[0.1, 0.5], [0.2, 0.5], [0.2, 0.9]] },
    { id: 'b', sector: 'Linden', outline: [[0.5, 0.1], [0.9, 0.1], [0.9, 0.3]] },
    // Sin contorno no cuenta para el encuadre.
    { id: 'c', sector: 'Linden', outline: null },
  ]);
  assert.deepEqual(stages.map((stage) => stage.name), ['Linden', 'Mitte']);
  const round = (bounds) => Object.fromEntries(Object.entries(bounds).map(([key, value]) => [key, Number(value.toFixed(6))]));
  assert.deepEqual(round(stages[1].bounds), { x0: 0.08, y0: 0.48, x1: 0.22, y1: 0.92 });
});

test('con una sola etapa dibujada no hay nada que elegir', () => {
  assert.deepEqual(planStages([
    { id: 'a', sector: 'Mitte', outline: square },
    { id: 'b', sector: 'Linden', outline: null },
  ]), []);
});
