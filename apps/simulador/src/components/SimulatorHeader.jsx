// Top bar: Notry brand and project on the left, "Cómo funciona" on the right. On phones it
// splits into three equal columns (project · Simulador · Cómo funciona).
import { CircleHelp } from 'lucide-react';
import './SimulatorHeader.css';

export default function SimulatorHeader({ projectName, onHelp }) {
  return (
    <header className="sim-header">
      <div className="sim-header__brand">
        <i aria-hidden="true" />
        <b>notry</b>
        <span>{projectName}</span>
      </div>
      {/* Only on phones, where the budget panel and its h1 live in a sheet. */}
      <strong className="sim-header__title">Simulador</strong>
      <button type="button" className="sim-header__help" onClick={onHelp}>
        <CircleHelp aria-hidden="true" />
        <span>Cómo funciona</span>
      </button>
    </header>
  );
}
