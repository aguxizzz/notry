// Stage picker to the left of Plano / Lista: the plan zooms on the chosen stage so its lots read
// bigger. Shares the pill look of ViewSwitch; each stage shows how many of its lots fit the budget.
import './StageSwitch.css';

/**
 * `stages` are names (planStages), `counts` maps a name to its lots in budget.
 * `inactive`: list view, where the stage doesn't apply. It keeps its place, so the row doesn't shift.
 */
export default function StageSwitch({ stages, counts, value, onChange, inactive = false }) {
  return (
    <div className="view-switch stage-switch" role="group" aria-label="Etapa" inert={inactive}>
      {stages.map((name) => (
        <button key={name} type="button" aria-pressed={name === value} onClick={() => onChange(name)}>
          {name}
          <span className="stage-switch__count" aria-label={`${counts.get(name) ?? 0} lotes en tu presupuesto`}>
            {counts.get(name) ?? 0}
          </span>
        </button>
      ))}
    </div>
  );
}
