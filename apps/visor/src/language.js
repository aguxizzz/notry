// Picks the language of the public pages (visor, simulador): `?lang=` in the link, then what the
// buyer chose before in this browser, then the browser's own language. Each app keeps its texts;
// this only decides which ones. Reads window only inside functions, so node tests can import it.

const STORAGE_KEY = 'notry.lang';

// Languages both pages are written in, Spanish first (the fallback). Names stay in their own language.
export const LANGUAGES = [
  { code: 'es', name: 'Español' },
  { code: 'en', name: 'English' },
  { code: 'de', name: 'Deutsch' },
  { code: 'pt', name: 'Português' },
];

/** "pt-BR" → "pt". Null for anything that isn't a string. */
const baseLanguage = (tag) => (typeof tag === 'string' ? tag.trim().toLowerCase().split(/[-_]/)[0] : null);

/**
 * First of `param`, `stored` and the `browser` list (navigator.languages order) that is in
 * `supported`, by base language: "de-AT" counts as "de". Falls back to `supported[0]`.
 */
export function pickLanguage({ param, stored, browser = [] }, supported) {
  const candidates = [param, stored, ...browser].map(baseLanguage);
  return candidates.find((lang) => lang && supported.includes(lang)) ?? supported[0];
}

/** Language for this page load, from the URL, the saved choice and the browser. */
export function detectLanguage(supported) {
  let stored = null;
  // Storage can throw (Safari private mode, a sandboxed iframe): then there's simply no saved choice.
  try { stored = window.localStorage.getItem(STORAGE_KEY); } catch { /* no storage */ }
  return pickLanguage({
    param: new URLSearchParams(window.location.search).get('lang'),
    stored,
    browser: navigator.languages?.length ? navigator.languages : [navigator.language],
  }, supported);
}

/**
 * Saves the buyer's pick and reloads with `?lang=` in the URL. The URL has to change too: a link
 * that came with `?lang=` would otherwise win over the saved choice on the reload.
 */
export function switchLanguage(lang) {
  try { window.localStorage.setItem(STORAGE_KEY, lang); } catch { /* no storage: the URL still carries it */ }
  const url = new URL(window.location.href);
  url.searchParams.set('lang', lang);
  window.location.replace(url);
}
