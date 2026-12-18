// Language picker for the header and the intro: the same Select as the lot filters, closed it
// shows the current code ("ES") and opens the list of languages. Picking one reloads the page
// in it (see switchLanguage).
import { useId } from 'react';
import { Globe } from 'lucide-react';
import Select from '../../../plataforma-web/src/ui/components/Select.jsx';
import { switchLanguage } from '../../../visor/src/language.js';
import { LANG, LANGUAGES, t } from '../i18n.js';
import './LanguageSwitch.css';

// Names stay in their own language: someone who can't read the current one still finds theirs.
const OPTIONS = LANGUAGES.map(({ code, name }) => ({ value: code, label: name, shortLabel: code.toUpperCase() }));

export default function LanguageSwitch({ className = '' }) {
  // The header and the intro can both be mounted: each picker needs its own id for its list.
  const id = useId();
  return (
    <div className={`language-switch ${className}`}>
      {/* Drawn over the trigger and click-through, so the whole pill opens the list. */}
      <Globe className="language-switch__globe" aria-hidden="true" />
      <Select
        id={id}
        ariaLabel={t.language}
        variant="ghost"
        size="lg"
        menuAlign="end"
        value={LANG}
        onChange={(event) => { if (event.target.value !== LANG) switchLanguage(event.target.value); }}
        options={OPTIONS}
      />
    </div>
  );
}
