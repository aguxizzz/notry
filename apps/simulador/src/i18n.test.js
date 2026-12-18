// Every language of the simulator must define the same texts as Spanish, so no key is
// undefined on screen when someone adds a text to one dictionary and forgets the rest.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DICTIONARIES, LANG, LANGUAGES } from './i18n.js';

/** "a.b.c" paths of every leaf, with the leaf's type (string, function, array length). */
function shape(value, path = '') {
  if (Array.isArray(value)) return [`${path}[${value.length}]`, ...value.flatMap((item, i) => shape(item, `${path}[${i}]`))];
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([key, item]) => shape(item, path ? `${path}.${key}` : key));
  return [`${path}:${typeof value}`];
}

test('every language mirrors the Spanish texts', () => {
  const spanish = shape(DICTIONARIES.es);
  for (const { code } of LANGUAGES) assert.deepEqual(shape(DICTIONARIES[code]), spanish, code);
});

test('node runs the simulator in Spanish', () => {
  assert.equal(LANG, 'es');
});
