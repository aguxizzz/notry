// Tests for the plan's fit, rotation and label placement.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  fitPlane, labelsFitAmounts, photoCrop, placePlane, planeMatrix, planLots, planStages, tweenCamera, tweenCrop, tweenPlane,
} from './planLayout.js';

// The prototype's drawing: portrait, 830 × 1245.
const portrait = { width: 830, height: 1245 };

test('en un espacio vertical el plano no gira y queda centrado', () => {
  // Con los márgenes (24 y 12) entra justo a escala 1.
  assert.deepEqual(fitPlane({ width: 854, height: 1257 }, portrait), {
    width: 830, height: 1245, left: 12, top: 6, angle: 0, originX: 0.5, originY: 0.5, scale: 1,
  });
});

test('con fill una etapa pegada al borde corre el plano hasta tapar el espacio', () => {
  // Etapa en la franja izquierda: centrada, el dibujo dejaría 200 px de fondo a la izquierda.
  const focus = { x0: 0, y0: 0.4, x1: 0.2, y1: 0.6 };
  const box = { width: 400, height: 400 };
  const centered = fitPlane(box, portrait, { focus });
  assert.equal(centered.left, 400 / 2 - 0.1 * centered.width);
  assert.ok(centered.left > 0);
  const filled = fitPlane(box, portrait, { focus, fill: true });
  assert.equal(filled.left, 0);
  // Arriba y abajo sobraba dibujo: ahí no se mueve.
  assert.equal(filled.top, centered.top);
  // La etapa sigue entrando entera.
  assert.ok(0.2 * filled.width <= box.width);
});

test('con fill y girado, el borde izquierdo de la imagen queda arriba', () => {
  // Girado 90°, la franja de arriba del dibujo (y chico) queda a la derecha en pantalla y el
  // borde izquierdo (x chico) arriba: una etapa en x0 = 0 dejaba fondo arriba.
  const focus = { x0: 0, y0: 0.4, x1: 0.2, y1: 0.6 };
  const box = { width: 400, height: 400 };
  const plane = fitPlane(box, portrait, { focus, fill: true, landscape: true });
  assert.equal(plane.angle, 90);
  // El punto de giro (centro del foco) cae a 0,1 × ancho del borde izquierdo de la imagen, que
  // girada es el borde de arriba: tiene que quedar en y = 0.
  const originOnScreenY = plane.top + plane.originY * plane.height;
  assert.equal(Math.round(originOnScreenY - plane.originX * plane.width), 0);
});

test('un dibujo más chico que el espacio no se corre aunque pida fill', () => {
  const plane = fitPlane({ width: 2000, height: 2000 }, portrait, { fill: true });
  assert.equal(plane.left, fitPlane({ width: 2000, height: 2000 }, portrait).left);
});

test('la matriz lleva el plano de partida a donde está la cámara', () => {
  // Espacio vertical: la matriz parte del plano sin girar.
  const box = { width: 700, height: 1000 };
  const base = fitPlane(box, portrait, { focus: { x0: 0.5, y0: 0.1, x1: 1, y1: 0.5 } });
  assert.equal(base.angle, 0);
  // Sin moverse, la identidad.
  assert.deepEqual(planeMatrix(base, base).map((v) => Math.round(v * 1e9) / 1e9 + 0), [1, 0, 0, 1, 0, 0]);
  // Con otra cámara girada, una esquina de la imagen cae donde la pondría el plano real.
  const plane = placePlane(box, portrait, { scale: base.scale / 2, originX: 0.3, originY: 0.7, angle: 90 });
  const [a, b, c, d, e, f] = planeMatrix(base, plane);
  // Esquina de arriba a la izquierda (0, 0) del plano base, en px del elemento base.
  const screen = [base.left + e, base.top + f];
  // En el plano real: (0, 0) gira 90° alrededor del origen y queda en left/top.
  const ox = plane.originX * plane.width;
  const oy = plane.originY * plane.height;
  const expected = [plane.left + ox + oy, plane.top + oy - ox];
  assert.deepEqual(screen.map(Math.round), expected.map(Math.round));
  // El ancho de la imagen base se achica a la mitad y gira: (1, 0) → (0, ½).
  assert.deepEqual([a, b, c, d].map((v) => Math.round(v * 1e9) / 1e9 + 0), [0, 0.5, -0.5, 0]);
});

test('el recorte de la foto se centra en la etapa y en el viaje abarca las dos', () => {
  // Etapa a la izquierda abajo: se recorta a la derecha y arriba para que quede en el centro.
  const mitte = photoCrop({ originX: 0.15, originY: 0.7 });
  assert.deepEqual(mitte.map((v) => Math.round(v * 100) / 100), [0.4, 0.7, 0, 0]);
  const linden = photoCrop({ originX: 0.7, originY: 0.35 });
  assert.deepEqual(tweenCrop(mitte, linden, 0), mitte);
  assert.deepEqual(tweenCrop(mitte, linden, 0.5).map((v) => Math.round(v * 100) / 100), [0, 0, 0, 0]);
  assert.deepEqual(tweenCrop(mitte, linden, 1), linden);
  // Si se vuelve antes de llegar, el recorte arranca donde estaba.
  const partial = tweenCrop(mitte, linden, 0.25);
  assert.ok(Math.abs(partial[1] - 0.35) < 1e-9);
  assert.deepEqual(tweenCrop(partial, mitte, 0), partial);
});

test('el giro en celular no salta a los 45 grados ni al invertir el viaje', () => {
  const box = { width: 400, height: 400 };
  const focus = { x0: 0, y0: 0.4, x1: 0.2, y1: 0.6 };
  const from = fitPlane(box, portrait, { focus, fill: true });
  const to = fitPlane(box, portrait, { focus, fill: true, landscape: true });
  const before = tweenPlane(from, to, 0.49999, 0.4);
  const after = tweenPlane(from, to, 0.50001, 0.4);
  const reverse = tweenPlane(after, from, 0, 0.4);
  for (const key of ['left', 'top', 'width', 'height', 'angle']) {
    assert.ok(Math.abs(before[key] - after[key]) < 0.1);
    assert.ok(Math.abs(reverse[key] - after[key]) < 1e-9);
    assert.ok(Math.abs(tweenPlane(from, to, 1, 0.4)[key] - to[key]) < 1e-9);
  }
});

test('la cámara entre dos etapas pasa por el medio y se aleja hasta ver las dos', () => {
  const from = { scale: 4, originX: 0.2, originY: 0.7, angle: 0 };
  const to = { scale: 1, originX: 0.7, originY: 0.3, angle: 0 };
  assert.deepEqual(tweenCamera(from, to, 0, 0.5), from);
  const end = tweenCamera(from, to, 1, 0.5);
  assert.equal(Math.round(end.scale * 1e9) / 1e9, 1);
  const middle = tweenCamera(from, to, 0.5, 0.5);
  assert.equal(Math.round(middle.originX * 100) / 100, 0.45);
  // Sin el alejamiento serían 2 (media geométrica de 4 y 1); con él, la escala de las dos juntas.
  assert.equal(Math.round(middle.scale * 1e9) / 1e9, 0.5);
  // Si las dos ya entran más cerca que el medio, no se aleja de más.
  assert.equal(Math.round(tweenCamera(from, to, 0.5, 3).scale * 1e9) / 1e9, 2);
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

test('otra cuota reutiliza el dibujo y un contorno nuevo reemplaza la geometría del mismo lote', () => {
  const lot = { id: 'a', name: 'Lote 12', outline: square, installmentArs: 120_000 };
  const [original] = planLots([lot]);
  const [updated] = planLots([{ ...lot, installmentArs: 95_000, badgeLabel: 'D12' }]);
  assert.equal(updated.label, original.label);
  assert.equal(updated.svgPoints, '0.1,0.1 0.3,0.1 0.3,0.2 0.1,0.2');
  assert.equal(updated.installmentArs, 95_000);
  assert.equal(updated.chip, 'D12');

  // Una actualización del proyecto puede corregir el dibujo sin cambiar el id.
  const [redrawn] = planLots([{ ...lot, outline: [[0, 0], [0.1, 0], [0, 1]] }]);
  assert.equal(redrawn.svgPoints, '0,0 0.1,0 0,1');
  assert.notDeepEqual(redrawn.label, original.label);
  assert.equal(labelsFitAmounts([redrawn], { width: 400, height: 600, angle: 0 }), false);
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
