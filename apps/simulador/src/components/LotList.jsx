// List view of the lots in budget, after the list filters, with what to do when it comes out
// empty: clear the filters, or (nothing in budget) the cheapest lot and the amount that reaches it.
import { ArrowRight, SearchX } from 'lucide-react';
import Button from '../../../plataforma-web/src/ui/components/Button.jsx';
import { t } from '../i18n.js';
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
 * `onOpen(lotId)` opens a row's detail; `onLocate(lotId)` (null without a plan) shows a lot on it.
 */
export default function LotList({ lots, inBudget, cheapest, monthlyArs, onOpen, onLocate, onClearFilters, onUseMonthly }) {
  if (lots.length) {
    return (
      <div className="lot-list">
        {lots.map((lot) => (
          <button key={lot.id} type="button" className="lot-list__row" onClick={() => onOpen(lot.id)}>
            <span className="lot-list__name">{lot.name}<small>{lotFacts(lot)}</small></span>
            <span className="lot-list__payment">
              {formatInstallment(lot)}
              <small>{lot.installmentArs ? t.ucbPerMonth(formatUcb(lot.installmentUcb)) : formatUsd(lot.listPriceUsd)}</small>
            </span>
            <ArrowRight aria-hidden="true" />
          </button>
        ))}
      </div>
    );
  }

  let empty;
  if (inBudget) {
    empty = (
      <Empty title={t.list.noResults}>
        <p>{t.list.noResultsText}</p>
        <Button onClick={onClearFilters}>{t.filters.clear}</Button>
      </Empty>
    );
  } else if (cheapest) {
    const { lot } = cheapest;
    const facts = lotFacts(lot);
    empty = (
      <Empty title={t.list.firstOption}>
        <p>
          {t.list.cheapestBefore(facts ? `${lot.name} (${facts})` : lot.name)}
          <b>{t.list.perMonth(formatArs(cheapest.monthlyArs - monthlyArs))}</b>{t.list.cheapestAfter}
        </p>
        <Button onClick={() => onUseMonthly(cheapest.monthlyArs)}>{t.card.useMonthly(formatArs(cheapest.monthlyArs))}</Button>
        {onLocate && lot.outline && (
          <button type="button" className="sim-link" onClick={() => onLocate(lot.id)}>{t.list.locate(lot.name)}</button>
        )}
      </Empty>
    );
  } else {
    empty = (
      <Empty title={t.list.none}>
        <p>{t.list.noneText}</p>
      </Empty>
    );
  }
  return <div className="lot-list is-empty" aria-live="polite">{empty}</div>;
}
