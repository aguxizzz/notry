// Verify that the tour windows follow wrapping controls and leaders only use right angles.
import assert from 'node:assert/strict';
import test from 'node:test';
import { guidePath, guideWindow } from './guideLayout.js';

test('one cutout contains both rows and keeps its border inside the viewport', () => {
  assert.deepEqual(guideWindow([
    { left: 0, top: 70, right: 320, bottom: 120 },
    { left: 60, top: 126, right: 260, bottom: 170 },
  ], 320, 600), { x: 2, y: 66, width: 316, height: 108 });
});

const label = { left: 350, right: 550, top: 300, bottom: 360 };
const card = { left: 150, right: 750, top: 200, bottom: 440 };
test('lot exits below the footer and budget takes one elbow from the left edge', () => {
  assert.equal(guidePath('lot', label, { x: 250, y: 500, width: 400, height: 90 }, 900, false, false, card).d, 'M450 440 V500');
  assert.equal(guidePath('budget', label, { x: 20, y: 80, width: 180, height: 48 }, 900, false, false, card).d, 'M150 330 H110 V128');
});

test('phone help line goes outside the budget button and meets help from below', () => {
  const help = { x: 260, y: 2, width: 128, height: 52 };
  const note = { ...label, right: 360 };
  assert.equal(guidePath('help', note, help, 390, true, false, { ...card, right: 369 }).d, 'M369 330 H385 V59 H324 V54');
});
