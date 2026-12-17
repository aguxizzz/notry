// First screen for a buyer arriving without a simulation in the link: what the simulator does, in
// three steps, and the budget form (the same BudgetPanel as the side panel) before the plan. A
// photo sits faded behind it, so the page shows people and not only UI. App.jsx decides when it shows.
// Imported, not in public/: Vite bundles them, so they also load when showcase mounts the simulator.
import photoDesktop from '../assets/intro-desktop.jpg';
import photoMobile from '../assets/intro-mobile.jpg';
import BudgetPanel from './BudgetPanel.jsx';
import './SimulatorIntro.css';

const STEPS = [
  ['Contanos tu presupuesto', 'Cuánto podés pagar por mes, si tenés un anticipo y en cuántos años.'],
  ['Mirá los lotes que entran', 'Te los marcamos en el plano, con la cuota de cada uno.'],
  ['Consultá por el que te guste', 'Le llega directo al equipo de ventas del proyecto.'],
];

/** `panelProps` are the same ones App gives the side panel; `onStart` leaves for the plan. */
export default function SimulatorIntro({ project, panelProps, onStart }) {
  return (
    <main className="sim-intro">
      {/* Decorative: alt="" and aria-hidden. Phones get a square crop around the couple for the top band. */}
      <picture className="sim-intro__photo" aria-hidden="true">
        <source media="(max-width: 850px)" srcSet={photoMobile} />
        <img src={photoDesktop} alt="" />
      </picture>

      <div className="sim-intro__copy">
        <div className="sim-intro__brand">
          {project.logoUrl ? <img src={project.logoUrl} alt={project.name} /> : <span>{project.name}</span>}
        </div>
        <h1>Encontrá el lote que entra en tu cuota</h1>
        <p className="sim-intro__lead">
          Mirá qué lotes de {project.name} podés pagar y cuánto te quedaría por mes, sin dejar tus datos.
        </p>
        <ol className="sim-intro__steps">
          {STEPS.map(([title, text]) => (
            <li key={title}><b>{title}</b><span>{text}</span></li>
          ))}
        </ol>
      </div>

      <section className="sim-intro__card" aria-labelledby="sim-intro-budget">
        <header className="sim-intro__card-head">
          <h2 id="sim-intro-budget">Tu presupuesto</h2>
          <p>Lo podés cambiar después, desde el simulador.</p>
        </header>
        <BudgetPanel {...panelProps} heading={false} onApply={onStart} applyLabel="Ver lotes en el plano" />
      </section>
    </main>
  );
}
