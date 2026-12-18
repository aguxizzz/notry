// First screen for a buyer arriving without a simulation in the link: what the simulator does, in
// three steps, and the budget form (the same BudgetPanel as the side panel) before the plan. A
// photo sits faded behind it, so the page shows people and not only UI. App.jsx decides when it shows.
// Imported, not in public/: Vite bundles them, so they also load when showcase mounts the simulator.
import photoDesktop from '../assets/intro-desktop.jpg';
import photoMobile from '../assets/intro-mobile.jpg';
import { t } from '../i18n.js';
import BudgetPanel from './BudgetPanel.jsx';
import LanguageSwitch from './LanguageSwitch.jsx';
import './SimulatorIntro.css';

/** `panelProps` are the same ones App gives the side panel; `onStart` leaves for the plan. */
export default function SimulatorIntro({ project, panelProps, onStart }) {
  return (
    <main className="sim-intro">
      {/* Decorative: alt="" and aria-hidden. Phones get a square crop around the couple for the top band. */}
      <picture className="sim-intro__photo" aria-hidden="true">
        <source media="(max-width: 850px)" srcSet={photoMobile} />
        <img src={photoDesktop} alt="" />
      </picture>
      {/* The intro has no header, so the language picker floats in its top right corner. */}
      <LanguageSwitch className="sim-intro__language" />

      <div className="sim-intro__copy">
        <div className="sim-intro__brand">
          {project.logoUrl ? <img src={project.logoUrl} alt={project.name} /> : <span>{project.name}</span>}
        </div>
        <h1>{t.intro.title}</h1>
        <p className="sim-intro__lead">{t.intro.lead(project.name)}</p>
        <ol className="sim-intro__steps">
          {t.intro.steps.map(([title, text]) => (
            <li key={title}><b>{title}</b><span>{text}</span></li>
          ))}
        </ol>
      </div>

      <section className="sim-intro__card" aria-labelledby="sim-intro-budget">
        <header className="sim-intro__card-head">
          <h2 id="sim-intro-budget">{t.intro.budget}</h2>
          <p>{t.intro.budgetHint}</p>
        </header>
        <BudgetPanel {...panelProps} onApply={onStart} applyLabel={t.intro.start} />
      </section>
    </main>
  );
}
