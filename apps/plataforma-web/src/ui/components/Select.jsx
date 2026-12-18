import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import './Select.css';

const SIZE_CLASS = { sm: 'select-trigger--sm', md: 'select-trigger--md', lg: 'select-trigger--lg' };
const VARIANT_CLASS = { default: '', ghost: 'select-trigger--ghost' };

export default function Select({
  id,
  label,
  ariaLabel,
  ariaDescribedBy,
  value,
  onChange,
  options,
  disabled = false,
  className = '',
  size = 'md',
  variant = 'default',
  hideChevron = false,
  // 'end': the list lines up with the trigger's right edge and grows to fit its options, for a
  // short trigger near the right of the screen (the simulator's "ES" language picker).
  menuAlign = 'start',
}) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [dropdownStyle, setDropdownStyle] = useState({});
  const [portalTarget, setPortalTarget] = useState(() => document.body);
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);

  // Inside a native modal <dialog> (the simulator's), a panel in <body> would sit under the
  // dialog's top layer whatever its z-index, so it goes inside the dialog instead.
  // Stable callback ref: runs once when the wrapper mounts, before the list can be opened.
  const setWrapper = useCallback((el) => {
    wrapperRef.current = el;
    if (el) setPortalTarget(el.closest('dialog') ?? document.body);
  }, []);

  const selected = options.find(o => o.value === value);
  const listboxId = `${id}-listbox`;
  const activeOptionId = activeIdx >= 0 ? `${id}-option-${options[activeIdx]?.value}` : undefined;

  useEffect(() => {
    if (!open || !triggerRef.current) return;

    const closeInstant = (event) => {
      const el = document.getElementById(listboxId);
      // Scroll dentro del propio listbox (lista larga de opciones) no debe
      // cerrarlo: el panel es position:fixed y no se desalinea del trigger.
      if (el && event.target instanceof Node && el.contains(event.target)) return;
      if (el) el.classList.add('select-dropdown--instant');
      setOpen(false);
      setActiveIdx(-1);
    };

    window.addEventListener('scroll', closeInstant, true);
    window.addEventListener('resize', closeInstant);
    return () => {
      window.removeEventListener('scroll', closeInstant, true);
      window.removeEventListener('resize', closeInstant);
    };
  }, [open, options.length, listboxId]);

  const getDropdownPosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return {};

    const estimatedHeight = Math.min(options.length * 38 + 8, 320);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight + 8 && rect.top > estimatedHeight + 8;

    if (menuAlign === 'end') {
      // No fixed width: a fixed panel shrinks to its content, never narrower than the trigger.
      const edge = { right: window.innerWidth - rect.right, left: 'auto', minWidth: rect.width };
      return openUpward
        ? { position: 'fixed', bottom: window.innerHeight - rect.top + 6, top: 'auto', ...edge }
        : { position: 'fixed', top: rect.bottom + 6, ...edge };
    }

    return openUpward
      ? { position: 'fixed', bottom: window.innerHeight - rect.top + 6, top: 'auto', left: rect.left, width: rect.width }
      : { position: 'fixed', top: rect.bottom + 6, left: rect.left, width: rect.width };
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      const dropdownEl = document.getElementById(listboxId);
      if (
        wrapperRef.current && !wrapperRef.current.contains(e.target) &&
        (!dropdownEl || !dropdownEl.contains(e.target))
      ) {
        setOpen(false);
        setActiveIdx(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [listboxId]);

  const handleToggle = () => {
    if (disabled) return;
    if (!open) {
      // Remove instant-close class before opening so the open animation plays normally
      const el = document.getElementById(listboxId);
      if (el) el.classList.remove('select-dropdown--instant');
      setDropdownStyle(getDropdownPosition());
    }
    setOpen(o => !o);
  };

  const handleSelect = (optValue) => {
    if (options.find(option => option.value === optValue)?.disabled) return;
    onChange({ target: { value: optValue } });
    setOpen(false);
    setActiveIdx(-1);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleToggle();
    } else if (e.key === 'Escape') {
      // With the list open, Escape only closes the list, not the <dialog> it may be in.
      if (open) e.preventDefault();
      setOpen(false);
      setActiveIdx(-1);
    } else if (e.key === 'ArrowDown' && open) {
      e.preventDefault();
      const idx = options.findIndex(o => o.value === value);
      const nextIdx = options.findIndex((option, optionIdx) => optionIdx > idx && !option.disabled);
      if (nextIdx >= 0) {
        setActiveIdx(nextIdx);
        handleSelect(options[nextIdx].value);
      }
    } else if (e.key === 'ArrowUp' && open) {
      e.preventDefault();
      const idx = options.findIndex(o => o.value === value);
      const prevIdx = options.findLastIndex((option, optionIdx) => optionIdx < idx && !option.disabled);
      if (prevIdx >= 0) {
        setActiveIdx(prevIdx);
        handleSelect(options[prevIdx].value);
      }
    }
  };

  return (
    <div className={`form-group ${className}`}>
      {label && <label htmlFor={id}>{label}</label>}
      <div className="select-wrapper" ref={setWrapper}>
        <button
          ref={triggerRef}
          type="button"
          id={id}
          className={`select-trigger${open ? ' select-trigger--open' : ''} ${SIZE_CLASS[size] || SIZE_CLASS.md} ${VARIANT_CLASS[variant] || ''}`.trim()}
          onClick={handleToggle}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-label={ariaLabel || undefined}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-describedby={ariaDescribedBy}
          aria-activedescendant={open ? activeOptionId : undefined}
        >
          <span
            key={selected?.value ?? 'empty'}
            className="select-trigger__label select-trigger__label--changing"
            aria-hidden="true"
          >
            {/* An option can carry a shorter text for the closed trigger ("ES" for "Español"). */}
            {selected ? (selected.shortLabel ?? selected.label) : '—'}
          </span>
          {!hideChevron && (
            <svg
              className="select-trigger__chevron"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          )}
        </button>

        {createPortal(
          <div
            id={listboxId}
            className={`select-dropdown${open ? ' select-dropdown--open' : ''}`}
            role="listbox"
            aria-label={ariaLabel || label}
            style={dropdownStyle}
          >
            {options.map((opt, idx) => (
              <button
                key={opt.value}
                id={`${id}-option-${opt.value}`}
                type="button"
                role="option"
                aria-selected={opt.value === value}
                aria-disabled={opt.disabled || undefined}
                disabled={opt.disabled}
                className={`select-option${opt.value === value ? ' select-option--selected' : ''}${opt.disabled ? ' select-option--disabled' : ''}`}
                onClick={() => handleSelect(opt.value)}
                onMouseEnter={() => setActiveIdx(idx)}
              >
                {opt.label}
              </button>
            ))}
          </div>,
          portalTarget
        )}
      </div>
    </div>
  );
}
