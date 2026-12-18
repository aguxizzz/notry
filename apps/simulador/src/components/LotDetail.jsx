// Body of the lot detail modal: price, down payment, balance and installment for the chosen lot,
// when the buyer could start the deed, and the way on to the consultation.
import { ArrowRight, MessageSquareText } from 'lucide-react';
import Button from '../../../plataforma-web/src/ui/components/Button.jsx';
import { t } from '../i18n.js';
import { formatArs, formatMonthYear, formatUcb, formatUsd, lotBreakdown, lotFacts, writingSchedule } from '../simulator.js';
import { isEditable } from '../sentConsultations.js';
import FactList from './FactList.jsx';
import './LotDetail.css';

/**
 * `terms` is the snapshot App takes when the modal opens: the candidate `lot`, `plan`,
 * `downPaymentArs` and `downPaymentUcb`. `onLocate` (null hides it) shows the lot on the plan,
 * for a detail opened from the list; `onViewInVisor` (null hides it) opens the 360 visor.
 * `sentEntry`: this browser's consultation for the lot (sentConsultations.js), if any. Then the action
 * opens it, and says it can still be changed while that's true.
 */
export default function LotDetail({ project, terms, sentEntry = null, onConsult, onLocate, onViewInVisor }) {
  const { lot, plan, downPaymentArs, downPaymentUcb } = terms;
  const { priceArs, appliedArs, balanceUcb, leftoverArs, cash } = lotBreakdown(project, lot, downPaymentArs);
  const { months, date } = writingSchedule(lot, downPaymentUcb);
  // A project without a threshold has nothing to promise about the deed.
  const hasThreshold = project.writingThresholdPercent != null;
  const facts = [project.name, lotFacts(lot)].filter(Boolean).join(' · ');

  return (
    <>
      <p>{facts}</p>
      <FactList rows={[
        [t.detail.listPrice, formatUsd(lot.listPriceUsd)],
        [t.detail.today, formatArs(priceArs)],
        [t.detail.applied, formatArs(appliedArs)],
        [t.detail.balance, `${formatUcb(balanceUcb)} UCB`],
        cash ? [t.detail.payment, t.cash] : [t.detail.installmentsOf(plan.installments), `${formatUcb(lot.installmentUcb)} UCB`],
        cash ? [t.detail.leftover, formatArs(leftoverArs)] : [t.detail.todayInstallment, formatArs(lot.installmentArs)],
      ]} />
      {hasThreshold && (
        <div className="lot-detail__deed">
          <b>{t.detail.deed} · {months ? formatMonthYear(date) : t.detail.reached}</b>
          <p>{t.detail.deedText(months, project.writingThresholdPercent)}</p>
        </div>
      )}
      <p className="lot-detail__note">{t.detail.note}</p>
      {sentEntry ? (
        // Not just "Consulta enviada": that read as a dead end, and it can still be corrected or undone.
        <Button size="lg" variant="outline" className="lot-detail__action" onClick={onConsult}>
          <MessageSquareText aria-hidden="true" /> {isEditable(sentEntry) ? t.detail.viewOrChange : t.detail.view}
        </Button>
      ) : (
        <Button size="lg" className="lot-detail__action" onClick={onConsult}>
          {t.detail.prepare} <ArrowRight aria-hidden="true" />
        </Button>
      )}
      {/* Side by side, not stacked: a second row of links was what pushed the modal into scrolling. */}
      {(onLocate || onViewInVisor) && (
        <div className="lot-detail__links">
          {onLocate && <button type="button" className="sim-link" onClick={onLocate}>{t.detail.locate}</button>}
          {onViewInVisor && <button type="button" className="sim-link" onClick={onViewInVisor}>{t.detail.visor}</button>}
        </div>
      )}
    </>
  );
}
