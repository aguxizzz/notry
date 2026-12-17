// The buyer's budget: monthly installment, down payment and term, plus the lot price they reach.
// Lives in the side panel on desktop and inside the bottom sheet on phones (see App.jsx).
import { Info, Minus, Plus, X } from 'lucide-react';
import Button from '../../../plataforma-web/src/ui/components/Button.jsx';
import { downPaymentCap, formatArs, formatUcb, formatUsd, maxLotPriceUsd, monthlyRange } from '../simulator.js';
import MoneyInput from './MoneyInput.jsx';
import MonthlySlider from './MonthlySlider.jsx';
import './BudgetPanel.css';

// Each tap on − / + moves the down payment by half a million pesos.
const DOWN_PAYMENT_STEP = 500_000;
const formatPlain = (value) => value.toLocaleString('es-AR');

/**
 * `selection` is the resolved one from useSimulatorState. `onClose` adds the X button (phone sheet);
 * `applyLabel` adds the bottom action, which runs `onApply` like Enter does ("Ver N lotes" in the
 * sheet, "Ver lotes" in the intro). The intro brings its own title, so it passes `heading={false}`.
 */
export default function BudgetPanel({ project, selection, dispatch, onShowRates, onClose, onApply, applyLabel, heading = true }) {
  const { monthlyArs, downPaymentArs, planId } = selection;
  const range = monthlyRange(project);
  const cap = downPaymentCap(project);
  const plan = project.plans.find((item) => item.id === planId);
  const setMonthly = (value) => dispatch({ type: 'setMonthly', value });
  const setDownPayment = (value) => dispatch({ type: 'setDownPayment', value: Math.min(value, cap) });

  return (
    <form
      className="budget"
      onSubmit={(event) => {
        // Enter in an amount commits it: drop focus so it shows formatted, then apply (close the
        // sheet, or leave the intro for the plan).
        event.preventDefault();
        document.activeElement?.blur();
        onApply?.();
      }}
    >
      {heading && (
        <div>
          <div className="budget__row">
            <h1>Simulador de compra</h1>
            {onClose && <button type="button" className="sim-icon-button" aria-label="Cerrar" onClick={onClose}><X /></button>}
          </div>
          <p className="budget__intro">Ajustá tu presupuesto para encontrar un lote.</p>
        </div>
      )}

      <div>
        <label htmlFor="budget-monthly">Cuota máxima por mes</label>
        <div className="budget__money">
          $ <MoneyInput id="budget-monthly" className="budget__amount budget__monthly" value={monthlyArs} max={range.max} format={formatPlain} onChange={setMonthly} />
          <small>ARS</small>
        </div>
        <MonthlySlider
          className="budget__range"
          aria-label="Cuota máxima en pesos"
          min={range.min}
          max={range.max}
          step={range.step}
          value={monthlyArs}
          onChange={setMonthly}
        />
        <div className="budget__row budget__scale"><span>{formatArs(range.min)}</span><span>{formatArs(range.max)}</span></div>
      </div>

      <div>
        <div className="budget__row"><label htmlFor="budget-down">Anticipo</label><small>Opcional</small></div>
        <div className="budget__stepper">
          <button type="button" aria-label="Restar 500 mil pesos" disabled={!downPaymentArs} onClick={() => setDownPayment(downPaymentArs - DOWN_PAYMENT_STEP)}><Minus /></button>
          <MoneyInput id="budget-down" className="budget__amount" value={downPaymentArs} max={cap} format={formatArs} onChange={setDownPayment} />
          <button type="button" aria-label="Sumar 500 mil pesos" disabled={downPaymentArs >= cap} onClick={() => setDownPayment(downPaymentArs + DOWN_PAYMENT_STEP)}><Plus /></button>
        </div>
      </div>

      <fieldset className="budget__terms">
        <legend>Plazo de financiación</legend>
        <div>
          {project.plans.map((item) => (
            <button key={item.id} type="button" aria-pressed={item.id === planId} onClick={() => dispatch({ type: 'setPlan', planId: item.id })}>
              {item.years} años<small>{item.installments} cuotas</small>
            </button>
          ))}
        </div>
      </fieldset>

      {plan && (
        <div className="budget__note">
          <div className="budget__row">
            <span className="budget__label">Precio máximo del lote</span>
            <button type="button" className="sim-icon-button" aria-label="Ver valores de referencia" onClick={onShowRates}><Info /></button>
          </div>
          <strong>{formatUsd(maxLotPriceUsd(project, selection))}</strong>
          <p>Anticipo + {plan.installments} cuotas de hasta <b>{formatUcb(monthlyArs / project.cementRateArs)} UCB</b>. El valor en pesos varía con el cemento.</p>
        </div>
      )}

      {applyLabel && (
        <footer className="budget__footer">
          <Button type="submit" size="lg">{applyLabel}</Button>
        </footer>
      )}
    </form>
  );
}
