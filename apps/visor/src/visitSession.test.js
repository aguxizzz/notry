// Tests for the visit timeout used by the visor analytics.
import { describe, expect, it } from 'vitest';
import { VISIT_TIMEOUT_MS, resolveVisit } from './visitSession.js';

const makeId = () => 'new-id';
const stored = (id, lastActivity) => JSON.stringify({ id, lastActivity });

describe('resolveVisit', () => {
  it('starts a visit when nothing is stored', () => {
    const r = resolveVisit(null, 1000, makeId);
    expect(r).toMatchObject({ id: 'new-id', renewed: true });
    expect(JSON.parse(r.value)).toEqual({ id: 'new-id', lastActivity: 1000 });
  });

  it('keeps the visit and moves lastActivity while within the timeout', () => {
    const now = 5000 + VISIT_TIMEOUT_MS;
    const r = resolveVisit(stored('old-id', 5000), now, makeId);
    expect(r).toMatchObject({ id: 'old-id', renewed: false });
    expect(JSON.parse(r.value).lastActivity).toBe(now);
  });

  it('renews after the timeout', () => {
    const r = resolveVisit(stored('old-id', 5000), 5001 + VISIT_TIMEOUT_MS, makeId);
    expect(r).toMatchObject({ id: 'new-id', renewed: true });
  });

  it('renews ids stored by the old version, which had no timestamp', () => {
    const r = resolveVisit('3f2c1a9e-0000-4000-8000-000000000000', 1000, makeId);
    expect(r).toMatchObject({ id: 'new-id', renewed: true });
  });

  it('renews on unparseable or incomplete values', () => {
    expect(resolveVisit('{not json', 1000, makeId).renewed).toBe(true);
    expect(resolveVisit(JSON.stringify({ id: 'x' }), 1000, makeId).renewed).toBe(true);
  });
});
