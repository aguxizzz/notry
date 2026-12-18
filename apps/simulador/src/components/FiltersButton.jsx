// "Filtros" pill for the list view. It sits left of Plano / Lista, in the same slot as the stage
// picker (which only applies to the plan), and swaps with it when the view changes (styles.css).
import { SlidersHorizontal } from 'lucide-react';
import { t } from '../i18n.js';
import './FiltersButton.css';

/** `count` is how many filters are on. `inactive`: plan view, where the button is hidden. */
export default function FiltersButton({ count, onClick, inactive = false }) {
  return (
    // Same pill as the switches (.view-switch), so the slot looks alike in both views.
    <div className="view-switch filters-button" inert={inactive}>
      <button type="button" className={count ? 'is-active' : undefined} aria-haspopup="dialog" onClick={onClick}>
        <SlidersHorizontal aria-hidden="true" />
        <span>{count ? `${t.views.filters} · ${count}` : t.views.filters}</span>
      </button>
    </div>
  );
}
