// Compact card under the plan with the chosen lot: name, sector and area, its installment and
// one action. When nothing fits the budget it shows the cheapest lot and offers the amount that reaches it.
import { ArrowRight } from 'lucide-react';
import Button from '../../../plataforma-web/src/ui/components/Button.jsx';
import { formatArs, formatInstallment, formatUcb, formatUsd, lotFacts } from '../simulator.js';
import './LotCard.css';

/**
 * `lot` is a candidate from computeSimulation. `suggestedArs` is set only when it's out of budget:
 * the monthly amount that reaches it, offered as "Usar $X por mes" through `onUseMonthly`.
 * `onOpen` is the action for a lot in budget (null hides it); `openLabel` names it.
 * `inactive`: hidden under the list, like the plan (see LotMap).
 */
export default function LotCard({ lot, monthlyArs, suggestedArs, onUseMonthly, onOpen, openLabel, inactive = false }) {
  const outOfBudget = suggestedArs != null;
  let note;
  if (outOfBudget) note = `Faltan ${formatArs(suggestedArs - monthlyArs)} / mes`;
  // A cash purchase has no monthly UCB: the lot's price says more.
  else note = lot.installmentArs ? `${formatUcb(lot.installmentUcb)} UCB / mes` : formatUsd(lot.listPriceUsd);

  return (
    <div className="lot-card" aria-live="polite" inert={inactive}>
      <div className="lot-card__info">
        <strong>{lot.name}</strong>
        <small>{lotFacts(lot)}</small>
      </div>
      <div className="lot-card__payment">
        <b>{formatInstallment(lot)}</b>
        <small>{note}</small>
      </div>
      {outOfBudget ? (
        <Button className="lot-card__action" onClick={() => onUseMonthly(suggestedArs)}>
          Usar {formatArs(suggestedArs)} por mes
        </Button>
      ) : onOpen && (
        <Button className="lot-card__action lot-card__open" onClick={onOpen}>
          {openLabel} <ArrowRight aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
