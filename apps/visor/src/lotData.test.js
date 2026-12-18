import { describe, it, expect } from 'vitest';
import { annId, isLinkedLot, annPoints, lotStatus, lotArea, sizeBuckets, filterLots, findLotInOtherStages } from './lotData.js';

describe('lectura de anotaciones', () => {
  it('uuid gana sobre id', () => {
    expect(annId({ uuid: 'u', id: 1 })).toBe('u');
    expect(annId({ id: 1 })).toBe(1);
  });

  it('un link a un lote lo encuentra por slug o por id, nunca a un POI', () => {
    const lot = { type: 'polygon', uuid: 'u', slug: 'lote-1' };
    expect(isLinkedLot(lot, 'u')).toBe(true);
    expect(isLinkedLot(lot, 'lote-1')).toBe(true);
    expect(isLinkedLot(lot, null)).toBe(false);
    expect(isLinkedLot({ type: 'poi', uuid: 'u' }, 'u')).toBe(false);
  });

  it('coordenadas en cualquiera de los tres formatos', () => {
    expect(annPoints({ panorama_coordinates: [[1, 1]], polygon: [[2, 2]] })).toEqual([[1, 1]]);
    expect(annPoints({ polygonPixels: [[3, 3]] })).toEqual([[3, 3]]);
    expect(annPoints({ polygon: [[2, 2]] })).toEqual([[2, 2]]);
    expect(annPoints({})).toEqual([]);
  });

  it('estado: status o estado; lo desconocido es no disponible', () => {
    expect(lotStatus({ status: 'sold' })).toBe('sold');
    expect(lotStatus({ estado: 'reserved' })).toBe('reserved');
    expect(lotStatus({ status: 'otro' })).toBe('unavailable');
    expect(lotStatus({})).toBe('unavailable');
  });

  it('superficie numérica o null', () => {
    expect(lotArea({ area_m2: '312.5' })).toBe(312.5);
    expect(lotArea({ area_m2: null })).toBe(null);
  });
});

const lot = (id, area, extra = {}) => ({ id, type: 'polygon', tooltip: `Lote ${id}`, area_m2: area, status: 'available', ...extra });

describe('sizeBuckets', () => {
  it('con menos de 6 superficies no hay rangos', () => {
    expect(sizeBuckets([lot(1, 300), lot(2, 400)])).toBe(null);
  });

  it('corta por tercios redondeando a 10', () => {
    const lots = [300, 310, 320, 400, 410, 420, 500, 510, 520].map((a, i) => lot(i, a));
    const buckets = sizeBuckets(lots);
    expect(buckets.map((b) => [b.min, b.max])).toEqual([[null, 400], [400, 500], [500, null]]);
    expect(buckets[0].test(400)).toBe(true);
    expect(buckets[1].test(401)).toBe(true);
  });
});

describe('filterLots', () => {
  const labels = new Map([[1, 'L1'], [12, 'L12'], [2, 'L2']]);
  const lots = [lot(1, 300), lot(12, 600, { status: 'sold', manzana: 'B' }), lot(2, null)];

  it('sin filtros devuelve todo', () => {
    expect(filterLots(lots, { labels })).toHaveLength(3);
  });

  it('solo disponibles', () => {
    expect(filterLots(lots, { labels, onlyAvailable: true }).map(annId)).toEqual([1, 2]);
  });

  it('un rango de superficie deja afuera los lotes sin superficie', () => {
    const bucket = { test: (a) => a < 500 };
    expect(filterLots(lots, { labels, bucket }).map(annId)).toEqual([1]);
  });

  it('búsqueda por número compara el comienzo', () => {
    expect(filterLots(lots, { labels, query: '1' }).map(annId)).toEqual([1, 12]);
    expect(filterLots(lots, { labels, query: '12' }).map(annId)).toEqual([12]);
  });

  it('búsqueda por texto incluye la manzana', () => {
    expect(filterLots(lots, { labels, query: 'manzana b' }).map(annId)).toEqual([12]);
  });
});

describe('el mismo lote en otra etapa', () => {
  const lot = (uuid, tooltip, manzana, status) => ({ type: 'polygon', uuid, tooltip, manzana, status });
  const stage = (id, annotations, launched = true) => ({ id, launched, visor: { annotations } });
  const mitte = stage('mitte', [lot('m1', 'Lote 1', 'B1', 'unavailable'), lot('m2', 'Lote 1', 'D', 'available')]);

  it('lo encuentra por nombre y manzana, aunque la etapa no esté lanzada', () => {
    const linden = stage('linden', [
      lot('l1', 'Lote 1', 'D', 'unavailable'),
      lot('l2', ' lote  1 ', 'b1', 'available'),
    ], false);
    const found = findLotInOtherStages([mitte, linden], 'mitte', mitte.visor.annotations[0]);
    expect(found.stage.id).toBe('linden');
    expect(annId(found.lot)).toBe('l2');
  });

  it('prefiere una etapa donde está disponible antes que una donde está reservado', () => {
    const a = stage('a', [lot('a1', 'Lote 1', 'B1', 'reserved')]);
    const b = stage('b', [lot('b1', 'Lote 1', 'B1', 'available')]);
    expect(findLotInOtherStages([mitte, a, b], 'mitte', mitte.visor.annotations[0]).stage.id).toBe('b');
    expect(findLotInOtherStages([mitte, a], 'mitte', mitte.visor.annotations[0]).stage.id).toBe('a');
  });

  it('nada si el lote está a la venta acá, si en la otra etapa tampoco se vende o si no hay otra', () => {
    const sold = stage('x', [lot('x1', 'Lote 1', 'B1', 'sold'), lot('x2', 'Lote 1', 'D', 'available')]);
    expect(findLotInOtherStages([mitte, sold], 'mitte', mitte.visor.annotations[1])).toBeNull();
    expect(findLotInOtherStages([mitte, sold], 'mitte', mitte.visor.annotations[0])).toBeNull();
    expect(findLotInOtherStages([mitte], 'mitte', mitte.visor.annotations[0])).toBeNull();
  });
});
