// Plano / Lista toggle above the results. The Filtros button of the list view is its own pill
// (FiltersButton), in the slot to the left that the stage picker uses on the plan.
import { List, Map as MapIcon } from 'lucide-react';
import './ViewSwitch.css';

/** Without `hasMap` there's only the list, so nothing to toggle. */
export default function ViewSwitch({ view, onChange, hasMap }) {
  if (!hasMap) return null;
  const listing = view === 'lista';

  return (
    <div className="view-switch">
      <button type="button" aria-pressed={!listing} onClick={() => onChange('plano')}><MapIcon aria-hidden="true" />Plano</button>
      <button type="button" aria-pressed={listing} onClick={() => onChange('lista')}><List aria-hidden="true" />Lista</button>
    </div>
  );
}
