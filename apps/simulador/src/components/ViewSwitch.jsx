// Plano / Lista toggle above the results. In list view a "Filtros" tab slides out of it
// (to the right on desktop, below on phones) without moving the two tabs.
import { List, Map as MapIcon, SlidersHorizontal } from 'lucide-react';
import Button from '../../../plataforma-web/src/ui/components/Button.jsx';
import './ViewSwitch.css';

/**
 * `filterCount` is how many filters are on; `onFilters` is null when the project has nothing to
 * filter by. Without `hasMap` there's only the list: just the Filtros button, if any.
 */
export default function ViewSwitch({ view, onChange, hasMap, filterCount, onFilters }) {
  const listing = view === 'lista';
  const filtersLabel = (
    <>
      <SlidersHorizontal aria-hidden="true" />
      <span>{filterCount ? `Filtros · ${filterCount}` : 'Filtros'}</span>
    </>
  );

  if (!hasMap) {
    return onFilters && (
      <Button variant="outline" className="view-switch-solo" aria-haspopup="dialog" onClick={onFilters}>{filtersLabel}</Button>
    );
  }

  return (
    <div className={`view-switch${listing ? ' is-listing' : ''}`}>
      <button type="button" aria-pressed={!listing} onClick={() => onChange('plano')}><MapIcon aria-hidden="true" />Plano</button>
      <button type="button" aria-pressed={listing} onClick={() => onChange('lista')}><List aria-hidden="true" />Lista</button>
      {onFilters && (
        <button
          type="button"
          className={`view-switch__filters${filterCount ? ' is-active' : ''}`}
          aria-haspopup="dialog"
          // Hidden by a clip while on the plan: inert keeps it out of the tab order too.
          inert={!listing}
          onClick={onFilters}
        >
          {filtersLabel}
        </button>
      )}
    </div>
  );
}
