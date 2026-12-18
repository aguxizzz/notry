import { describe, it, expect, afterEach, vi } from 'vitest';
import { formatPrice, getSubmittedLotsSet, markLotAsSubmitted } from './lotFormat.js';
import { getLoteLabels, badgeLabelFromName, badgeLabelFromLot, localizeLotName } from './loteLabels.js';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('formatPrice', () => {
  it('formatea números sin decimales y deja pasar texto', () => {
    expect(formatPrice('25000')).toBe(`$${(25000).toLocaleString('es-AR')}`);
    expect(formatPrice('Consultar')).toBe('Consultar');
    expect(formatPrice(null)).toBe('');
  });
});

describe('precalificaciones enviadas', () => {
  it('sin localStorage no rompe (modo privado)', () => {
    expect(getSubmittedLotsSet()).toEqual(new Set());
    expect(() => markLotAsSubmitted('x')).not.toThrow();
  });

  it('recuerda los lotes enviados', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    markLotAsSubmitted('loteo:a');
    markLotAsSubmitted('loteo:a');
    markLotAsSubmitted('loteo:b');
    expect(getSubmittedLotsSet()).toEqual(new Set(['loteo:a', 'loteo:b']));
  });
});

describe('getLoteLabels', () => {
  it('usa badge_label y si falta lo deriva del nombre, solo para lotes', () => {
    const anns = [
      { id: 'a', type: 'polygon', tooltip: 'Lote 12', badge_label: 'B1-12' },
      { id: 'p', type: 'poi', tooltip: 'Club house' },
      { uuid: 'b', type: 'polygon', tooltip: 'Lote 1 B1', badge_label: '  ' },
      { id: 'c', type: 'polygon' },
    ];
    expect([...getLoteLabels(anns)]).toEqual([['a', 'B1-12'], ['b', '1 B1']]);
  });

  it('sin badge_label arma manzana + número', () => {
    const anns = [{ id: 'a', type: 'polygon', tooltip: 'Lote 11', manzana: 'D' }];
    expect([...getLoteLabels(anns)]).toEqual([['a', 'D11']]);
  });
});

describe('badgeLabelFromLot', () => {
  it('pega la manzana al número del lote', () => {
    expect(badgeLabelFromLot('Lote 11', 'D')).toBe('D11');
    expect(badgeLabelFromLot('lote3a', 'C')).toBe('C3a');
    expect(badgeLabelFromLot('Lote 4', 'Manzana B')).toBe('B4');
    expect(badgeLabelFromLot('Lote 4', 'Mz. B')).toBe('B4');
  });

  it('separa con guion si la manzana termina en número', () => {
    expect(badgeLabelFromLot('Lote 3', '12')).toBe('12-3');
    expect(badgeLabelFromLot('Lote 3', 'B1')).toBe('B1-3');
  });

  it('se queda con el nombre si no es un número a secas o no entra', () => {
    expect(badgeLabelFromLot('Lote 1 B1', 'B')).toBe('1 B1');
    expect(badgeLabelFromLot('Lote 12', null)).toBe('12');
    expect(badgeLabelFromLot('Lote 12', '  ')).toBe('12');
    expect(badgeLabelFromLot('Lote 123', 'Norte')).toBe('123');
  });
});

describe('badgeLabelFromName', () => {
  it('saca el prefijo "lote" con o sin espacio', () => {
    expect(badgeLabelFromName('Lote 12')).toBe('12');
    expect(badgeLabelFromName('lote10a')).toBe('10a');
    expect(badgeLabelFromName('Lote')).toBe('Lote');
    expect(badgeLabelFromName('test01')).toBe('test01');
    expect(badgeLabelFromName(null)).toBe('');
  });

  it('entiende el nombre ya traducido', () => {
    expect(badgeLabelFromName('Lot 12')).toBe('12');
    expect(badgeLabelFromName('Grundstück 1 B1')).toBe('1 B1');
    expect(badgeLabelFromName('Lotus 3')).toBe('Lotus 3');
  });
});

describe('localizeLotName', () => {
  it('cambia solo la palabra "lote" del principio', () => {
    expect(localizeLotName('Lote 12', 'Lot')).toBe('Lot 12');
    expect(localizeLotName('lote10a', 'Grundstück')).toBe('Grundstück10a');
    expect(localizeLotName('Loteo norte', 'Lot')).toBe('Loteo norte');
    expect(localizeLotName('Casa del lago', 'Lot')).toBe('Casa del lago');
    expect(localizeLotName(null, 'Lot')).toBe('');
  });
});
