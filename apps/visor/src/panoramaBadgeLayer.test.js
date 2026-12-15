// Shrink rule shared by the WebGL chips and their HTML copies in the orbit.
import { describe, expect, it } from 'vitest';
import { badgeShrink } from './panoramaBadgeLayer.js';

describe('badgeShrink', () => {
  it('keeps the full size when the lot has room', () => {
    expect(badgeShrink([200, 100], [50, 30])).toEqual({ scale: 1, fade: 1 });
  });

  it('shrinks to fit the narrowest side of the lot', () => {
    // Width allows 40 * 0.9 / 50 = 0.72; height has plenty of room.
    const { scale, fade } = badgeShrink([40, 100], [50, 30]);
    expect(scale).toBeCloseTo(0.72);
    expect(fade).toBe(1);
  });

  it('stops at the minimum size and fades out below it', () => {
    expect(badgeShrink([25, 100], [50, 30]).scale).toBe(0.5);
    expect(badgeShrink([10, 100], [50, 30])).toEqual({ scale: 0.5, fade: 0 });
  });
});
