// Stored record of the consultations already sent (sentConsultations.js).
import assert from 'node:assert/strict';
import test from 'node:test';

import { addSent, isEditable, parseSent, sentStorageKey, withEntry } from './sentConsultations.js';

test('la clave separa los proyectos', () => {
  assert.notEqual(sentStorageKey('a'), sentStorageKey('b'));
});

test('lo guardado roto o ausente se lee como ninguna consulta', () => {
  assert.deepEqual(parseSent(null), {});
  assert.deepEqual(parseSent('no es json'), {});
  assert.deepEqual(parseSent('[1, 2]'), {});
});

test('una consulta guardada se lee con sus datos', () => {
  const sent = parseSent('{"lote-1":{"name":"Ana","phone":"1155550000","sentAt":"2026-12-15T12:00:00.000Z"}}');
  assert.equal(sent['lote-1'].phone, '1155550000');
});

test('marcar un lote agrega la consulta sin tocar las anteriores', () => {
  const before = { 'lote-1': { name: 'Ana', phone: '1', sentAt: 'x' } };
  const after = addSent(before, 'lote-2', { name: 'Ana', phone: '1155550000' }, new Date('2026-12-15T12:00:00Z'));
  assert.deepEqual(Object.keys(after), ['lote-1', 'lote-2']);
  assert.equal(after['lote-2'].sentAt, '2026-12-15T12:00:00.000Z');
  assert.equal(Object.keys(before).length, 1);
});

test('el id y el token se guardan solo si llegaron los dos', () => {
  const withToken = addSent({}, 'lote-1', { name: 'Ana', phone: '1', id: 'p-1', token: 't' });
  assert.equal(withToken['lote-1'].token, 't');
  assert.equal(isEditable(withToken['lote-1']), true);
  const old = addSent({}, 'lote-1', { name: 'Ana', phone: '1', id: 'p-1' });
  assert.equal('id' in old['lote-1'], false);
  assert.equal(isEditable(old['lote-1']), false);
});

test('una consulta que tomó un asesor ya no se puede cambiar', () => {
  assert.equal(isEditable({ token: 't', locked: true }), false);
});

test('reemplazar una consulta cambia solo ese lote, y null la borra', () => {
  const before = { 'lote-1': { name: 'Ana' }, 'lote-2': { name: 'Bea' } };
  assert.deepEqual(withEntry(before, 'lote-1', { name: 'Ana María' }), { 'lote-1': { name: 'Ana María' }, 'lote-2': { name: 'Bea' } });
  assert.deepEqual(withEntry(before, 'lote-1', null), { 'lote-2': { name: 'Bea' } });
  assert.equal(Object.keys(before).length, 2);
});
