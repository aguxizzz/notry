// Body of the lot detail modal: price, down payment, balance and installment for the chosen lot,
// when the buyer could start the deed, and the way on to the consultation.
import { ArrowRight, MessageSquareText } from 'lucide-react';
import Button from '../../../plataforma-web/src/ui/components/Button.jsx';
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
        ['Precio de lista', formatUsd(lot.listPriceUsd)],
        ['Valor de hoy', formatArs(priceArs)],
        ['Anticipo aplicado', formatArs(appliedArs)],
        ['Saldo', `${formatUcb(balanceUcb)} UCB`],
        cash ? ['Forma de pago', 'Contado'] : [`${plan.installments} cuotas de`, `${formatUcb(lot.installmentUcb)} UCB`],
        cash ? ['Anticipo sobrante', formatArs(leftoverArs)] : ['Cuota en pesos de hoy', formatArs(lot.installmentArs)],
      ]} />
      {hasThreshold && (
        <div className="lot-detail__deed">
          <b>Escrituración · {months ? formatMonthYear(date) : 'Umbral alcanzado'}</b>
          <p>
            {months ? `Con ${months} ${months === 1 ? 'cuota' : 'cuotas'} llegarías al` : 'Ya cubrís el'}{' '}
            {project.writingThresholdPercent}% necesario para iniciar el trámite. Sujeto al contrato.
          </p>
        </div>
      )}
      <p className="lot-detail__note">Simulación de referencia. Las cuotas en pesos varían con el precio del cemento.</p>
      {sentEntry ? (
        // Not just "Consulta enviada": that read as a dead end, and it can still be corrected or undone.
        <Button size="lg" variant="outline" className="lot-detail__action" onClick={onConsult}>
          <MessageSquareText aria-hidden="true" /> {isEditable(sentEntry) ? 'Ver o cambiar tu consulta' : 'Ver tu consulta'}
        </Button>
      ) : (
        <Button size="lg" className="lot-detail__action" onClick={onConsult}>
          Preparar consulta <ArrowRight aria-hidden="true" />
        </Button>
      )}
      {/* Side by side, not stacked: a second row of links was what pushed the modal into scrolling. */}
      {(onLocate || onViewInVisor) && (
        <div className="lot-detail__links">
          {onLocate && <button type="button" className="sim-link" onClick={onLocate}>Ver en el plano</button>}
          {onViewInVisor && <button type="button" className="sim-link" onClick={onViewInVisor}>Ver en el visor 360</button>}
        </div>
      )}
    </>
  );
}
