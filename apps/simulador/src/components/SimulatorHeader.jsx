// Top bar: the project's logo (or its name when there's no logo), then "Simulador", with "Cómo funciona" and the
// language on the right. On phones it splits into three equal columns (logo or name · Simulador · help and language).
import { CircleHelp } from 'lucide-react';
import { t } from '../i18n.js';
import LanguageSwitch from './LanguageSwitch.jsx';
import './SimulatorHeader.css';

/** `logoUrl` is the project's own logo; without one the name alone stands for the project. */
export default function SimulatorHeader({ projectName, logoUrl, onHelp }) {
  return (
    <header className="sim-header">
      <div className={`sim-header__brand${logoUrl ? ' sim-header__brand--logo' : ''}`}>
        {/* alt="" because the name right after it already says it to screen readers. */}
        {logoUrl && <img src={logoUrl} alt="" />}
        <span>{projectName}</span>
      </div>
      <strong className="sim-header__title">{t.header.title}</strong>
      <div className="sim-header__actions">
        <button type="button" className="sim-header__help" onClick={onHelp}>
          <CircleHelp aria-hidden="true" />
          <span>{t.header.help}</span>
        </button>
        <LanguageSwitch />
      </div>
    </header>
  );
}
