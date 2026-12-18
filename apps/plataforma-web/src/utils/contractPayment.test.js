// Check payment distribution without mounting the collections screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPayment } from './contractPayment.js';

const contract = { installments: [
  { id: 1, amount: 10 }, { id: 2, amount: 100, paid_amount: 20 }, { id: 3, remaining_amount: 50 },
] };

test('payments start at the selected installment and share one batch', () => {
  const result = applyPayment(contract, { installmentId: 2, body: { amount: 90 }, batchId: 'batch' });
  assert.equal(result.installments[0], contract.installments[0]);
  assert.equal(result.paid_count, 1);
  assert.equal(result.pending_count, 2);
  assert.equal(result.total_pending_amount, 50);
  assert.deepEqual(result.installments.slice(1).map(i => i.payments[0].amount), [80, 10]);
  assert.ok(result.installments.slice(1).every(i => i.payments[0].payment_batch_id === 'batch'));
  assert.equal(contract.installments[1].paid_amount, 20);
});

test('invalid payment or missing installment preserves the snapshot', () => {
  assert.equal(applyPayment(contract, { installmentId: 2, body: { amount: 0 } }), contract);
  assert.equal(applyPayment(contract, { installmentId: 4, body: { amount: 20 } }), contract);
});
