// Order of the language sources for the public pages: link, saved choice, browser, fallback.
import { describe, expect, it } from 'vitest';
import { pickLanguage } from './language.js';

const SUPPORTED = ['es', 'en', 'de', 'pt'];

describe('pickLanguage', () => {
  it('lets ?lang= win over the saved choice and the browser', () => {
    expect(pickLanguage({ param: 'de', stored: 'pt', browser: ['en-US'] }, SUPPORTED)).toBe('de');
  });

  it('uses the saved choice before the browser', () => {
    expect(pickLanguage({ param: null, stored: 'pt', browser: ['en-US'] }, SUPPORTED)).toBe('pt');
  });

  it('matches regional browser tags by their base language', () => {
    expect(pickLanguage({ browser: ['de-AT', 'en'] }, SUPPORTED)).toBe('de');
    expect(pickLanguage({ browser: ['pt_BR'] }, SUPPORTED)).toBe('pt');
  });

  it('skips unsupported languages down the browser list', () => {
    expect(pickLanguage({ browser: ['fr-FR', 'it', 'en-GB'] }, SUPPORTED)).toBe('en');
  });

  it('ignores an unknown ?lang= and falls back to the first supported language', () => {
    expect(pickLanguage({ param: 'xx', browser: ['ja'] }, SUPPORTED)).toBe('es');
    expect(pickLanguage({}, SUPPORTED)).toBe('es');
  });
});
