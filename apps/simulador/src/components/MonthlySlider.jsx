// Monthly budget slider that moves smoothly but sets the amount in whole steps ($10.000).
// A native range with step=10000 makes the thumb teleport between stops, which shows on short ranges.
import { useEffect, useRef, useState } from 'react';

// How long the thumb takes to glide to the snapped amount after the pointer lets go.
const SETTLE_MS = 160;
// Keyboard moves in budget steps; the input's own step is tiny and would barely move the amount.
const KEY_STEPS = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 };

/**
 * While dragging, the thumb follows the pointer (`position`) and `onChange` gets the amount
 * rounded to `step`. On release the thumb glides from where it is to that amount.
 */
export default function MonthlySlider({ value, min, max, step, onChange, ...props }) {
  // Where the thumb is drawn while dragging or gliding; null means "at value".
  const [position, setPosition] = useState(null);
  const frame = useRef(0);
  const shown = position ?? value;
  const snap = (raw) => Math.min(max, Math.max(min, Math.round(raw / step) * step));

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const settle = () => {
    cancelAnimationFrame(frame.current);
    const from = position;
    if (from == null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPosition(null);
      return;
    }
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / SETTLE_MS);
      // Ease-out cubic: fast at first, gentle as it lands on the stop.
      const eased = 1 - (1 - t) ** 3;
      if (t < 1) {
        setPosition(from + (value - from) * eased);
        frame.current = requestAnimationFrame(tick);
      } else {
        setPosition(null);
      }
    };
    frame.current = requestAnimationFrame(tick);
  };

  return (
    <input
      {...props}
      type="range"
      min={min}
      max={max}
      // 100 positions per budget step: fine enough that the thumb tracks the pointer.
      step={step / 100}
      value={shown}
      style={{ '--fill': `${((shown - min) / (max - min)) * 100}%` }}
      onChange={(event) => {
        cancelAnimationFrame(frame.current);
        const raw = Number(event.target.value);
        setPosition(raw);
        onChange(snap(raw));
      }}
      onPointerUp={settle}
      onBlur={settle}
      onKeyDown={(event) => {
        // Handled here so keys move whole steps and never leave a half-way position behind.
        let next = null;
        if (event.key in KEY_STEPS) next = snap(value + KEY_STEPS[event.key] * step);
        else if (event.key === 'Home') next = min;
        else if (event.key === 'End') next = max;
        if (next == null) return;
        event.preventDefault();
        cancelAnimationFrame(frame.current);
        setPosition(null);
        onChange(next);
      }}
    />
  );
}
