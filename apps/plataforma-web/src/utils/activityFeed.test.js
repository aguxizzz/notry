// Feed merge: server rows win, pending local entries stay until their row arrives.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeActivityFeed } from './activityFeed.js';

const row = (id, ts, description = `log ${id}`, extra = {}) => ({ id, type: 'lote_updated', description, ts, ...extra });

test('a row the server stopped sending drops out of the feed', () => {
  const previous = [row('b', 2), row('a', 1)];
  assert.deepEqual(mergeActivityFeed(previous, [row('a', 1)]).map(a => a.id), ['a']);
});

test('a local entry stays until its server row arrives, then the row replaces it', () => {
  const local = row('tmp', 3, 'Lote "A" actualizado', { isOptimistic: true });
  const waiting = mergeActivityFeed([local, row('a', 1)], [row('a', 1)]);
  assert.deepEqual(waiting.map(a => a.id), ['tmp', 'a']);

  const arrived = mergeActivityFeed(waiting, [row('real', 3, 'Lote "A" actualizado'), row('a', 1)]);
  assert.deepEqual(arrived.map(a => a.id), ['real', 'a']);
});

test('two real rows with the same text both show', () => {
  const merged = mergeActivityFeed([], [row('x', 2, 'Lote "A" actualizado'), row('y', 1, 'Lote "A" actualizado')]);
  assert.equal(merged.length, 2);
});

test('same rows keep the previous array so React skips the update', () => {
  const previous = [row('a', 1)];
  assert.equal(mergeActivityFeed(previous, [row('a', 1)]), previous);
});
