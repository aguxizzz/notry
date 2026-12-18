// Compact card under the plan with the chosen lot: name, sector and area, its installment and
// one action. When nothing fits the budget it shows the cheapest lot and offers the amount that reaches it.
import { useEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';
import Button from '../../../plataforma-web/src/ui/components/Button.jsx';
import { t } from '../i18n.js';
import { formatArs, formatInstallment, formatUcb, formatUsd, lotFacts } from '../simulator.js';
import './LotCard.css';

/**
 * `lot` is a candidate from computeSimulation. `suggestedArs` is set only when it's out of budget:
 * the monthly amount that reaches it, offered as "Usar $X por mes" through `onUseMonthly`.
 * `onOpen` opens the detail of a lot in budget (null hides the button).
 * `inactive`: hidden under the list, like the plan (see LotMap).
 */
export default function LotCard({ lot, monthlyArs, suggestedArs, onUseMonthly, onOpen, inactive = false, guideOpen }) {
  const ref = useRef(null);
  const shownLot = useRef(null);
  // Each new lot brings the card up from below, the cue that it now shows another one. Played
  // with element.animate instead of remounting the card through a key, so the live region
  // stays the same node and screen readers keep announcing the change.
  useEffect(() => {
    // A moving card would slide past the guide's cutout. Don't replay it on dismissal either.
    if (shownLot.current === lot.id) return;
    shownLot.current = lot.id;
    if (guideOpen || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current?.animate(
      [{ opacity: 0, transform: 'translateY(28px)' }, { opacity: 1, transform: 'none' }],
      { duration: 320, easing: 'cubic-bezier(.2, .8, .3, 1)' },
    );
  }, [lot.id, guideOpen]);

  const outOfBudget = suggestedArs != null;
  let note;
  if (outOfBudget) note = t.card.short(formatArs(suggestedArs - monthlyArs));
  // A cash purchase has no monthly UCB: the lot's price says more.
  else note = lot.installmentArs ? t.ucbPerMonth(formatUcb(lot.installmentUcb)) : formatUsd(lot.listPriceUsd);

  return (
    <div ref={ref} className="lot-card" aria-live="polite" inert={inactive}>
      <div className="lot-card__info">
        <span className="lot-card__eyebrow">{outOfBudget ? t.card.closest : t.card.chosen}</span>
        <strong>{lot.name}</strong>
        <small>{lotFacts(lot)}</small>
      </div>
      <div className="lot-card__payment">
        <b>{formatInstallment(lot)}</b>
        <small>{note}</small>
      </div>
      {outOfBudget ? (
        <Button className="lot-card__action" onClick={() => onUseMonthly(suggestedArs)}>
          {t.card.useMonthly(formatArs(suggestedArs))}
        </Button>
      ) : onOpen && (
        <Button className="lot-card__action lot-card__open" onClick={onOpen}>
          {t.card.detail} <ArrowRight aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
