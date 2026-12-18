// Covers edits and rollbacks against a snapshot shared by concurrent writes.
import assert from 'node:assert/strict';
import test from 'node:test';
import { insertSyncRow, removeSyncRow, updateSyncRow } from './syncRows.js';

test('edits a lot without mutating the snapshot or replacing unrelated data', () => {
  const first = { id: 'a', name: 'A1', price: '200' };
  const second = { id: 'b', name: 'B1' };
  const snapshot = { lots: [first, second], dashboard: { total_lotes: 2 } };

  const edited = updateSyncRow(snapshot, 'lots', 'a', row => ({ ...row, name: 'A2', price: null }));

  assert.deepEqual(edited.lots[0], { id: 'a', name: 'A2', price: null });
  assert.equal(snapshot.lots[0].name, 'A1');
  assert.equal(edited.lots[1], second);
  assert.equal(edited.dashboard, snapshot.dashboard);
});

test('rolling back one lot preserves another edit and never restores a deleted lot', () => {
  const previous = { id: 'a', name: 'A1' };
  const editedSecond = { id: 'b', name: 'B2' };
  const current = { lots: [{ id: 'a', name: 'A2' }, editedSecond] };

  const restored = updateSyncRow(current, 'lots', 'a', () => previous);
  assert.equal(restored.lots[0], previous);
  assert.equal(restored.lots[1], editedSecond);

  const afterDelete = { lots: [editedSecond] };
  assert.equal(updateSyncRow(afterDelete, 'lots', 'a', () => previous), afterDelete);
});

test('restores a failed client deletion without undoing a separate edit', () => {
  const first = { id: 'a', name: 'Ana' };
  const snapshot = { prospectos: [first, { id: 'b', name: 'Beto' }], dashboard: { total_prospectos: 2 } };
  const deleted = removeSyncRow(snapshot, 'prospectos', 'a');
  assert.equal(deleted.dashboard.total_prospectos, 1);

  const edited = updateSyncRow(deleted, 'prospectos', 'b', row => ({ ...row, last_contact: 'today' }));
  const restored = insertSyncRow(edited, 'prospectos', first, 0);
  assert.equal(restored.prospectos[0], first);
  assert.equal(restored.prospectos[1].last_contact, 'today');
  assert.equal(restored.dashboard.total_prospectos, 2);
});

test('undoes one rejected creation while keeping another new row', () => {
  const snapshot = { lots: [] };
  const first = { id: 'a', name: 'A1' };
  const second = { id: 'b', name: 'B1' };
  const created = insertSyncRow(insertSyncRow(snapshot, 'lots', first), 'lots', second);
  assert.equal(insertSyncRow(created, 'lots', first), created);
  assert.deepEqual(removeSyncRow(created, 'lots', first.id).lots, [second]);
});
