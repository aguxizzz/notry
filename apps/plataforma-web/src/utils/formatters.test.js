// Verify the contact labels that Kanban and the inventory tooltip share.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatRelativeContact } from './formatters.js';

test('formats contact dates at the same minute, hour and day boundaries', () => {
  const now = new Date('2026-12-02T12:00:00Z');
  assert.equal(formatRelativeContact(null, now), null);
  assert.equal(formatRelativeContact('2026-12-02T11:59:30Z', now), 'Ahora');
  assert.equal(formatRelativeContact('2026-12-02T11:59:00Z', now), 'Hace 1m');
  assert.equal(formatRelativeContact('2026-12-02T11:00:00Z', now), 'Hace 1h');
  assert.equal(formatRelativeContact('2026-12-01T12:00:00Z', now), 'Ayer');
  assert.equal(formatRelativeContact('2026-11-26T12:00:00Z', now), 'Hace 6d');

  const lastWeek = '2026-11-25T12:00:00Z';
  const calendarDate = new Date(lastWeek).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
  assert.equal(formatRelativeContact(lastWeek, now), calendarDate);
});
