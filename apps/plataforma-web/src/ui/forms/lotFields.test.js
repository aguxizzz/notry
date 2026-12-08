// Protect the validation rules and error priorities used by both lot forms.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_LOT_AREA_M2, MAX_LOT_COMMENTS_LENGTH, MAX_LOT_PRICE, validateLotForm } from './lotFields.js';

const validLot = { loteo_id: 'loteo-1', name: 'Lote 1', price: '100', area_m2: '200', status: 'available' };

test('returns the first error in the order used by each form', () => {
  const missingNameAndPrice = { ...validLot, name: ' ', price: '' };
  assert.equal(validateLotForm(missingNameAndPrice), 'El precio es requerido');
  assert.equal(
    validateLotForm(missingNameAndPrice, { nameBeforePrice: true }),
    'El nombre del lote es requerido',
  );
  assert.equal(
    validateLotForm({ ...missingNameAndPrice, loteo_id: '' }, { nameBeforePrice: true }),
    'Debes seleccionar un loteo',
  );
});

test('keeps the shared numeric limits and optional field checks', () => {
  assert.equal(validateLotForm(validLot), null);
  assert.equal(validateLotForm({ ...validLot, price: String(MAX_LOT_PRICE), area_m2: String(MAX_LOT_AREA_M2) }), null);
  assert.equal(validateLotForm({ ...validLot, price: '0' }), 'El precio debe ser un número positivo');
  assert.equal(
    validateLotForm({ ...validLot, price: String(MAX_LOT_PRICE + 1) }),
    `El precio no puede superar ${MAX_LOT_PRICE.toLocaleString('es-AR')}`,
  );
  assert.equal(
    validateLotForm({ ...validLot, area_m2: String(MAX_LOT_AREA_M2 + 1) }),
    `El área no puede superar ${MAX_LOT_AREA_M2.toLocaleString('es-AR')} m²`,
  );
  assert.equal(
    validateLotForm({ ...validLot, frente: '0', comments: 'x'.repeat(MAX_LOT_COMMENTS_LENGTH + 1) }),
    `Las observaciones no pueden superar los ${MAX_LOT_COMMENTS_LENGTH} caracteres`,
  );
  assert.equal(validateLotForm({ ...validLot, frente: '0' }), 'El frente debe ser un número positivo');
});
