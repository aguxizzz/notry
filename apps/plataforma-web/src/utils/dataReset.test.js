// Filter for partial deletes: presets, custom ranges and the Buenos Aires day.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildResetFilter, isFullReset, todayInAnalyticsTz } from './dataReset.js';

// 01:30 UTC on the 18th is still the 17th in Buenos Aires (UTC-3).
const NOW = new Date('2026-12-18T01:30:00Z');

test('today is the Buenos Aires day, not the UTC one', () => {
  assert.equal(todayInAnalyticsTz(NOW), '2026-12-17');
});

test('no filters means a full reset', () => {
  const filter = buildResetFilter({}, NOW);
  assert.deepEqual(filter, {});
  assert.equal(isFullReset(filter), true);
});

test('presets count today and cross month boundaries', () => {
  assert.deepEqual(buildResetFilter({ period: '1' }, NOW), { date_from: '2026-12-17', date_to: '2026-12-17' });
  assert.deepEqual(buildResetFilter({ period: '30' }, NOW), { date_from: '2026-11-18', date_to: '2026-12-17' });
});

test('target and dates combine', () => {
  const filter = buildResetFilter({ target: { loteo_ids: ['abc'] }, period: '7' }, NOW);
  assert.deepEqual(filter, { loteo_ids: ['abc'], date_from: '2026-12-11', date_to: '2026-12-17' });
  assert.equal(isFullReset(filter), false);
});

test('custom range accepts an open end and rejects unusable ranges', () => {
  assert.deepEqual(buildResetFilter({ period: 'custom', from: '2026-12-01' }), { date_from: '2026-12-01' });
  assert.equal(buildResetFilter({ period: 'custom' }), null);
  assert.equal(buildResetFilter({ period: 'custom', from: '2026-12-10', to: '2026-12-09' }), null);
});
