// Tests for the active-time counter behind the visor's `active_time` events.
import { describe, expect, it } from 'vitest';
import { IDLE_MS, MAX_SECONDS_PER_SEND, createActiveTimer } from './activeTime.js';

const s = (seconds) => seconds * 1000;

describe('createActiveTimer', () => {
  it('counts from the start while the visitor keeps interacting', () => {
    const timer = createActiveTimer(0);
    timer.interact(s(30));
    expect(timer.take(s(50))).toBe(50);
  });

  it('stops counting IDLE_MS after the last interaction', () => {
    const timer = createActiveTimer(0);
    timer.interact(s(10));
    // Ten minutes later only the minute after the interaction counted.
    expect(timer.take(s(600))).toBe((s(10) + IDLE_MS) / 1000);
  });

  it('starts again on the next interaction after being idle', () => {
    const timer = createActiveTimer(0);
    expect(timer.take(s(300))).toBe(IDLE_MS / 1000);
    timer.interact(s(400));
    expect(timer.take(s(420))).toBe(20);
  });

  it('does not count while the tab is hidden', () => {
    const timer = createActiveTimer(0);
    timer.setVisible(false, s(20));
    timer.interact(s(40)); // a stray event while hidden still counts nothing
    expect(timer.take(s(50))).toBe(20);
  });

  it('treats coming back to the tab as an interaction', () => {
    const timer = createActiveTimer(0);
    timer.setVisible(false, s(10));
    timer.setVisible(true, s(500));
    expect(timer.take(s(530))).toBe(10 + 30);
  });

  it('sends only what accumulated since the last take', () => {
    const timer = createActiveTimer(0);
    expect(timer.take(s(20))).toBe(20);
    timer.interact(s(25));
    expect(timer.take(s(40))).toBe(20);
    expect(timer.take(s(40))).toBe(0);
  });

  it('carries the sub-second remainder to the next take', () => {
    const timer = createActiveTimer(0);
    expect(timer.take(1500)).toBe(1);
    expect(timer.take(2600)).toBe(1); // 0.5 s left over + 1.1 s, 0.6 s left
    expect(timer.take(2900)).toBe(0);
    expect(timer.take(3000)).toBe(1); // 0.6 + 0.4 completes a second
  });

  it('caps a single send at what the back accepts', () => {
    const timer = createActiveTimer(0);
    for (let t = 0; t <= s(300); t += s(30)) timer.interact(t);
    expect(timer.take(s(300))).toBe(MAX_SECONDS_PER_SEND);
  });
});
