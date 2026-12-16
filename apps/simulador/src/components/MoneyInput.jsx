// Peso amount input: plain digits while it has focus, formatted ("1.250.000") once it loses it.
// Formatting on every keystroke would move the caret around while the buyer types.
import { useState } from 'react';
import { flushSync } from 'react-dom';

/**
 * `value` is a number and `onChange` gets a number, already capped at `max`. `format` turns the
 * number into the resting text. Other props (id, aria-label, className) go to the <input>.
 */
export default function MoneyInput({ value, onChange, max = Infinity, format, ...props }) {
  // Null while not editing: then the field shows the formatted value.
  const [draft, setDraft] = useState(null);

  return (
    <input
      {...props}
      inputMode="numeric"
      autoComplete="off"
      value={draft ?? format(value)}
      onFocus={(event) => {
        // flushSync puts the raw digits in the field right now, so select() covers them. Selecting
        // a frame later instead would swallow a digit typed in between.
        flushSync(() => setDraft(value ? String(value) : ''));
        event.currentTarget.select();
      }}
      onChange={(event) => {
        // 12 digits is already more than any lot costs in pesos.
        const digits = event.target.value.replace(/\D/g, '').slice(0, 12);
        const next = Math.min(Number(digits) || 0, max);
        // Show the cap right away instead of a number the simulation isn't using.
        setDraft(digits ? String(next) : '');
        onChange(next);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}
