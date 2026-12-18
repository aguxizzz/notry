// Form inside the "Filtrar lista" dialog: sector, minimum area and maximum price, each one only
// when the project's lots give it something to choose (see filterOptions in simulator.js).
import { useState } from 'react';
import Button from '../../../plataforma-web/src/ui/components/Button.jsx';
import Select from '../../../plataforma-web/src/ui/components/Select.jsx';
import { t } from '../i18n.js';
import { formatUsd } from '../simulator.js';

// '' is the "no filter" option in the draft; the state keeps null for it.
const draftValue = (value) => value ?? '';
const fromDraft = (value) => (value === '' ? null : value);

/**
 * Keeps a draft that starts from `filters`; nothing changes until "Aplicar filtros".
 * Mount it only while the dialog is open, so a closed-without-applying draft doesn't come back.
 */
export default function LotFilters({ options, filters, onApply, onClear }) {
  const [sector, setSector] = useState(draftValue(filters.sector));
  const [minArea, setMinArea] = useState(draftValue(filters.minArea));
  const [maxPriceUsd, setMaxPriceUsd] = useState(draftValue(filters.maxPriceUsd));

  const handleSubmit = (event) => {
    event.preventDefault();
    // Option values are already numbers for area and price, so filterLots compares m² and dollars.
    onApply({ sector: fromDraft(sector), minArea: fromDraft(minArea), maxPriceUsd: fromDraft(maxPriceUsd) });
  };

  return (
    <form className="sim-form" onSubmit={handleSubmit}>
      {options.sectors.length > 0 && (
        <Select
          id="filter-sector"
          label={t.filters.sector}
          size="lg"
          value={sector}
          onChange={(event) => setSector(event.target.value)}
          options={[
            { value: '', label: t.filters.allSectors },
            ...options.sectors.map((value) => ({ value, label: value })),
          ]}
        />
      )}
      {options.minAreas.length > 0 && (
        <Select
          id="filter-area"
          label={t.filters.minArea}
          size="lg"
          value={minArea}
          onChange={(event) => setMinArea(event.target.value)}
          options={[
            { value: '', label: t.filters.anyArea },
            ...options.minAreas.map((area) => ({ value: area, label: `${area} m²` })),
          ]}
        />
      )}
      {options.maxPricesUsd.length > 0 && (
        <Select
          id="filter-price"
          label={t.budget.maxPrice}
          size="lg"
          value={maxPriceUsd}
          onChange={(event) => setMaxPriceUsd(event.target.value)}
          options={[
            { value: '', label: t.filters.noLimit },
            ...options.maxPricesUsd.map((price) => ({ value: price, label: formatUsd(price) })),
          ]}
        />
      )}
      <Button type="submit" size="lg">{t.filters.apply}</Button>
      <button type="button" className="sim-link" onClick={onClear}>{t.filters.clear}</button>
    </form>
  );
}
