export const MAX_LOT_AREA_M2 = 99999999.99;
export const MAX_LOT_PRICE = 9999999999.99;
export const MAX_LOT_COMMENTS_LENGTH = 2000;
export const MAX_LOT_SIDE_M = 99999.99;
export const MAX_LOT_MANZANA_LENGTH = 20;

export const LOT_ORIENTATIONS = ['Norte', 'Noreste', 'Este', 'Sureste', 'Sur', 'Suroeste', 'Oeste', 'Noroeste'];

// Valida frente/fondo (opcionales). Devuelve el mensaje de error o null.
export function validateLotSides(form) {
  for (const [key, label] of [['frente', 'El frente'], ['fondo', 'El fondo']]) {
    if (form[key] === '' || form[key] == null) continue;
    const n = parseFloat(form[key]);
    if (isNaN(n) || n <= 0) return `${label} debe ser un número positivo`;
    if (n > MAX_LOT_SIDE_M) return `${label} no puede superar ${MAX_LOT_SIDE_M.toLocaleString('es-AR')} m`;
  }
  if (form.manzana?.length > MAX_LOT_MANZANA_LENGTH) {
    return `La manzana no puede superar los ${MAX_LOT_MANZANA_LENGTH} caracteres`;
  }
  return null;
}

function validateLotName(name) {
  return !name || name.trim() === '' ? 'El nombre del lote es requerido' : null;
}

function validateLotPrice(price) {
  if (!price) return 'El precio es requerido';
  const priceNum = parseFloat(price);
  if (isNaN(priceNum) || priceNum <= 0) {
    return 'El precio debe ser un número positivo';
  }
  if (priceNum > MAX_LOT_PRICE) {
    return `El precio no puede superar ${MAX_LOT_PRICE.toLocaleString('es-AR')}`;
  }
  return null;
}

// Devuelve el primer error. Al editar, el nombre tiene prioridad sobre el precio.
export function validateLotForm(form, { nameBeforePrice = false } = {}) {
  if (!form.loteo_id) return 'Debes seleccionar un loteo';

  const nameOrPriceError = nameBeforePrice
    ? validateLotName(form.name) || validateLotPrice(form.price)
    : validateLotPrice(form.price) || validateLotName(form.name);
  if (nameOrPriceError) return nameOrPriceError;

  if (!form.area_m2) return 'El área es requerida';
  const areaNum = parseFloat(form.area_m2);
  if (isNaN(areaNum) || areaNum <= 0) {
    return 'El área debe ser un número positivo';
  }
  if (areaNum > MAX_LOT_AREA_M2) {
    return `El área no puede superar ${MAX_LOT_AREA_M2.toLocaleString('es-AR')} m²`;
  }
  if (!form.status) return 'El estado es requerido';
  if (form.comments?.length > MAX_LOT_COMMENTS_LENGTH) {
    return `Las observaciones no pueden superar los ${MAX_LOT_COMMENTS_LENGTH} caracteres`;
  }
  return validateLotSides(form);
}

export const getLotFields = (loteos = []) => [
  {
    name: 'name',
    label: 'Nombre',
    type: 'text',
    placeholder: 'Ej: Lote 1',
  },
  {
    name: 'loteo_id',
    label: 'Loteo',
    type: 'select',
    options: [
      { value: '', label: 'Seleccionar loteo...' },
      ...loteos.map(l => ({ value: l.id, label: l.name })),
    ],
  },
  {
    type: 'group',
    fields: [
      {
        name: 'price',
        label: 'Precio',
        type: 'number',
        step: '0.01',
        max: MAX_LOT_PRICE,
        placeholder: 'Ej: 100000',
      },
      {
        name: 'status',
        label: 'Estado',
        type: 'select',
        options: [
          { value: 'available', label: 'Disponible' },
          { value: 'reserved', label: 'Reservado' },
          { value: 'sold', label: 'Vendido' },
          { value: 'unavailable', label: 'No disponible' },
        ],
      },
    ],
  },
  {
    // Las observaciones van con los datos comerciales para dejar espacio a las fotos.
    name: 'comments',
    label: 'Observaciones',
    type: 'textarea',
    placeholder: 'Notas u observaciones sobre el lote...',
    maxLength: MAX_LOT_COMMENTS_LENGTH,
  },
  {
    // Las tres medidas comparten una fila para dejar sitio a las fotos.
    type: 'group',
    pane: 'secondary',
    fields: [
      {
        name: 'area_m2',
        label: 'Área (m²)',
        type: 'number',
        step: '0.01',
        max: MAX_LOT_AREA_M2,
        placeholder: 'Ej: 500',
      },
      {
        name: 'frente',
        label: 'Frente (m)',
        type: 'number',
        step: '0.01',
        max: MAX_LOT_SIDE_M,
        placeholder: 'Ej: 12',
      },
      {
        name: 'fondo',
        label: 'Fondo (m)',
        type: 'number',
        step: '0.01',
        max: MAX_LOT_SIDE_M,
        placeholder: 'Ej: 30',
      },
    ],
  },
  {
    type: 'group',
    pane: 'secondary',
    fields: [
      {
        name: 'manzana',
        label: 'Manzana',
        type: 'text',
        maxLength: MAX_LOT_MANZANA_LENGTH,
        placeholder: 'Ej: B',
      },
      {
        name: 'orientation',
        label: 'Orientación',
        type: 'select',
        options: [
          { value: '', label: 'Sin especificar' },
          ...LOT_ORIENTATIONS.map(o => ({ value: o, label: o })),
        ],
      },
    ],
  },
];
