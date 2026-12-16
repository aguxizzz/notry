// List view of the lots in budget, after the list filters, with what to do when it comes out
// empty: clear the filters, or (nothing in budget) the cheapest lot and the amount that reaches it.
import { ArrowRight, SearchX } from 'lucide-react';
import Button from '../../../plataforma-web/src/ui/components/Button.jsx';
import { formatArs, formatInstallment, formatUcb, formatUsd, lotFacts } from '../simulator.js';
import './LotList.css';

/** Centered message that replaces the rows. */
function Empty({ title, children }) {
  return (
    <div className="lot-list__empty">
      <SearchX aria-hidden="true" />
      <h2>{title}</h2>
      {children}
    </div>
  );
}

/**
 * `lots`: candidates after the filters. `inBudget`: how many there were before them, to tell
 * "the filters hid everything" from "nothing fits". `cheapest` is cheapestOption()'s result.
 * `onOpen(lotId)` makes rows clickable; `onLocate(lotId)` (null without a plan) shows a lot on it.
 */
export default function LotList({ lots, inBudget, cheapest, monthlyArs, onOpen, onLocate, onClearFilters, onUseMonthly }) {
  if (lots.length) {
    return (
      <div className="lot-list">
        {lots.map((lot) => {
          const content = (
            <>
              <span className="lot-list__name">{lot.name}<small>{lotFacts(lot)}</small></span>
              <span className="lot-list__payment">
                {formatInstallment(lot)}
                <small>{lot.installmentArs ? `${formatUcb(lot.installmentUcb)} UCB / mes` : formatUsd(lot.listPriceUsd)}</small>
              </span>
            </>
          );
          return onOpen ? (
            <button key={lot.id} type="button" className="lot-list__row" onClick={() => onOpen(lot.id)}>
              {content}<ArrowRight aria-hidden="true" />
            </button>
          ) : (
            <div key={lot.id} className="lot-list__row">{content}</div>
          );
        })}
      </div>
    );
  }

  let empty;
  if (inBudget) {
    empty = (
      <Empty title="Sin resultados con estos filtros">
        <p>Hay lotes dentro de tu presupuesto. Quitá los filtros para verlos todos.</p>
        <Button onClick={onClearFilters}>Quitar filtros</Button>
      </Empty>
    );
  } else if (cheapest) {
    const { lot } = cheapest;
    const facts = lotFacts(lot);
    empty = (
      <Empty title="Tu primera opción">
        <p>
          El {lot.name}{facts && ` (${facts})`} tiene la cuota más baja. Te faltan{' '}
          <b>{formatArs(cheapest.monthlyArs - monthlyArs)} por mes</b> para alcanzarla con este plazo.
        </p>
        <Button onClick={() => onUseMonthly(cheapest.monthlyArs)}>Usar {formatArs(cheapest.monthlyArs)} por mes</Button>
        {onLocate && lot.outline && (
          <button type="button" className="sim-link" onClick={() => onLocate(lot.id)}>Ver {lot.name} en el plano</button>
        )}
      </Empty>
    );
  } else {
    empty = (
      <Empty title="No hay lotes disponibles">
        <p>Este proyecto no tiene lotes a la venta en este momento.</p>
      </Empty>
    );
  }
  return <div className="lot-list is-empty" aria-live="polite">{empty}</div>;
}
