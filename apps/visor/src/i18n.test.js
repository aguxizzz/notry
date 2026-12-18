// Every language of the visor must define the same texts as Spanish, so no key is undefined
// on screen when someone adds a text to one dictionary and forgets the rest.
import { describe, expect, it } from 'vitest';
import { DICTIONARIES, LANG } from './i18n.js';
import { LANGUAGES } from './language.js';

/** "a.b.c" paths of every leaf, with the leaf's type (string, function, array length). */
function shape(value, path = '') {
  if (Array.isArray(value)) return [`${path}[${value.length}]`, ...value.flatMap((item, i) => shape(item, `${path}[${i}]`))];
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([key, item]) => shape(item, path ? `${path}.${key}` : key));
  return [`${path}:${typeof value}`];
}

describe('i18n', () => {
  it('every language mirrors the Spanish texts', () => {
    const spanish = shape(DICTIONARIES.es);
    for (const { code } of LANGUAGES) expect(shape(DICTIONARIES[code]), code).toEqual(spanish);
  });

  it('node runs the visor in Spanish', () => {
    expect(LANG).toBe('es');
  });
});
