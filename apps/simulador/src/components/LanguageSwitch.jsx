// Language picker for the header and the intro: shows the current code ("ES") and opens the
// native list of languages. Picking one reloads the page in it (see switchLanguage).
import { ChevronDown, Globe } from 'lucide-react';
import { switchLanguage } from '../../../visor/src/language.js';
import { LANG, LANGUAGES, t } from '../i18n.js';
import './LanguageSwitch.css';

export default function LanguageSwitch({ className = '' }) {
  return (
    <label className={`language-switch ${className}`}>
      <Globe aria-hidden="true" />
      <span aria-hidden="true">{LANG.toUpperCase()}</span>
      <ChevronDown aria-hidden="true" />
      {/* A transparent native select over the pill: phones open their own picker, and
          screen readers get a plain labelled select. Names stay in their own language. */}
      <select aria-label={t.language} value={LANG} onChange={(event) => switchLanguage(event.target.value)}>
        {LANGUAGES.map(({ code, name }) => <option key={code} value={code} lang={code}>{name}</option>)}
      </select>
    </label>
  );
}
