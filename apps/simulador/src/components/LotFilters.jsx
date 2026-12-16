// Form inside the "Filtrar lista" dialog: sector, minimum area and maximum price, each one only
// when the project's lots give it something to choose (see filterOptions in simulator.js).
import Button from '../../../plataforma-web/src/ui/components/Button.jsx';
import { formatUsd } from '../simulator.js';
import './LotFilters.css';

/**
 * Uncontrolled: the selects start from `filters` and nothing changes until "Aplicar filtros".
 * Mount it only while the dialog is open, so a closed-without-applying draft doesn't come back.
 */
export default function LotFilters({ options, filters, onApply, onClear }) {
  const handleSubmit = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // Numbers in the state, so filterLots compares m² and dollars, not strings. '' means no filter.
    const number = (name) => (form.get(name) ? Number(form.get(name)) : null);
    onApply({ sector: form.get('sector') || null, minArea: number('minArea'), maxPriceUsd: number('maxPriceUsd') });
  };

  return (
    // Native selects on purpose: the phone's own picker, and no dropdown stuck under the dialog's top layer.
    <form className="lot-filters" onSubmit={handleSubmit}>
      {options.sectors.length > 0 && (
        <>
          <label htmlFor="filter-sector">Sector</label>
          <select id="filter-sector" name="sector" defaultValue={filters.sector ?? ''}>
            <option value="">Todos los sectores</option>
            {options.sectors.map((sector) => <option key={sector}>{sector}</option>)}
          </select>
        </>
      )}
      {options.minAreas.length > 0 && (
        <>
          <label htmlFor="filter-area">Superficie mínima</label>
          <select id="filter-area" name="minArea" defaultValue={filters.minArea ?? ''}>
            <option value="">Cualquier superficie</option>
            {options.minAreas.map((area) => <option key={area} value={area}>{area} m²</option>)}
          </select>
        </>
      )}
      {options.maxPricesUsd.length > 0 && (
        <>
          <label htmlFor="filter-price">Precio máximo del lote</label>
          <select id="filter-price" name="maxPriceUsd" defaultValue={filters.maxPriceUsd ?? ''}>
            <option value="">Sin límite</option>
            {options.maxPricesUsd.map((price) => <option key={price} value={price}>{formatUsd(price)}</option>)}
          </select>
        </>
      )}
      <Button type="submit" size="lg">Aplicar filtros</Button>
      <button type="button" className="sim-link" onClick={onClear}>Quitar filtros</button>
    </form>
  );
}
