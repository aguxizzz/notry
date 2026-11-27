// Sale terms made up for demos and videos (delivery, payment, expensas), turned on with
// `?ejemplo=1`. The back doesn't store these yet; when it does, they should arrive in this
// same shape (building.sale) with `example: false`, and the ficha won't need to change.

export const SAMPLE_SALE = {
  example: true,
  delivery: 'Diciembre 2027',
  payment: 'Anticipo del 30% y el saldo en hasta 36 cuotas en pesos, ajustadas por índice CAC.',
  // Monthly ARS per m² of the unit, so a bigger unit shows a higher figure and the
  // numbers stay consistent across the building.
  expensasPerM2: 2000,
};

// Only with the flag: the public link of a real building must never show invented terms.
export function saleFor(search = window.location.search) {
  return new URLSearchParams(search).get('ejemplo') === '1' ? SAMPLE_SALE : null;
}

// Estimated monthly expensas of a unit, rounded to $5.000 so it reads as an estimate.
export function expensasOf(sale, unit) {
  if (!sale?.expensasPerM2 || !unit.total) return null;
  return Math.round((unit.total * sale.expensasPerM2) / 5000) * 5000;
}
