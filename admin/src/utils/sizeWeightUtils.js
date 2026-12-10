/**
 * Structured Size / Weight Parsing, Formatting & Unit Master
 * Backward-compatible with legacy `size` strings (e.g. "5.6 ml", "30g", "100 ML").
 */

export const SIZE_UNIT_GROUPS = [
  {
    group: 'Weight',
    units: [
      { id: 'mg', label: 'mg' },
      { id: 'g', label: 'g' },
      { id: 'kg', label: 'kg' }
    ]
  },
  {
    group: 'Volume',
    units: [
      { id: 'ml', label: 'ml' },
      { id: 'L', label: 'L' }
    ]
  },
  {
    group: 'Length',
    units: [
      { id: 'mm', label: 'mm' },
      { id: 'cm', label: 'cm' },
      { id: 'm', label: 'm' }
    ]
  },
  {
    group: 'Quantity',
    units: [
      { id: 'pcs', label: 'pcs' },
      { id: 'piece', label: 'piece' },
      { id: 'pieces', label: 'pieces' },
      { id: 'pack', label: 'pack' },
      { id: 'set', label: 'set' },
      { id: 'pair', label: 'pair' }
    ]
  },
  {
    group: 'Custom',
    units: [
      { id: 'custom', label: 'Custom Unit' }
    ]
  }
];

export const ALL_STANDARD_UNITS = SIZE_UNIT_GROUPS
  .filter(g => g.group !== 'Custom')
  .flatMap(g => g.units.map(u => u.id));

const UNIT_CANONICAL_MAP = new Map(
  ALL_STANDARD_UNITS.map(u => [u.toLowerCase(), u])
);

export function normalizeStandardUnit(rawUnit) {
  if (!rawUnit) return '';
  const clean = String(rawUnit).trim();
  if (!clean) return '';
  if (clean.toLowerCase() === 'custom') return 'custom';
  return UNIT_CANONICAL_MAP.get(clean.toLowerCase()) || '';
}

export function formatSizeWeight({ size_value, size_unit, custom_size_unit, size } = {}) {
  const val = size_value !== undefined && size_value !== null ? String(size_value).trim() : '';
  const unit = size_unit !== undefined && size_unit !== null ? String(size_unit).trim() : '';
  const custom = custom_size_unit !== undefined && custom_size_unit !== null ? String(custom_size_unit).trim() : '';

  const effectiveUnit = unit === 'custom' ? custom : (normalizeStandardUnit(unit) || unit);

  if (val && effectiveUnit) {
    return `${val} ${effectiveUnit}`;
  }
  if (val) {
    return val;
  }
  if (effectiveUnit && unit !== 'custom') {
    return effectiveUnit;
  }
  if (typeof size === 'string' && size.trim() && size.trim().toLowerCase() !== 'undefined' && size.trim().toLowerCase() !== 'null') {
    return size.trim();
  }
  return '';
}

export function parseSizeWeight(rawSize, explicitValue = undefined, explicitUnit = undefined, explicitCustomUnit = undefined) {
  const hasExplicitValue = explicitValue !== undefined && explicitValue !== null && String(explicitValue).trim() !== '';
  const hasExplicitUnit = explicitUnit !== undefined && explicitUnit !== null && String(explicitUnit).trim() !== '';

  if (hasExplicitValue || hasExplicitUnit) {
    const val = hasExplicitValue ? String(explicitValue).trim() : '';
    const normUnit = normalizeStandardUnit(explicitUnit);
    const unit = normUnit || (hasExplicitUnit ? 'custom' : '');
    const custom = unit === 'custom'
      ? String(explicitCustomUnit || (normUnit ? '' : explicitUnit) || '').trim()
      : '';
    return {
      size_value: val,
      size_unit: unit,
      custom_size_unit: custom,
      size: formatSizeWeight({ size_value: val, size_unit: unit, custom_size_unit: custom })
    };
  }

  const raw = rawSize !== undefined && rawSize !== null ? String(rawSize).trim() : '';
  if (!raw || raw.toLowerCase() === 'undefined' || raw.toLowerCase() === 'null') {
    return { size_value: '', size_unit: '', custom_size_unit: '', size: '' };
  }

  // Match leading integer/decimal followed by optional unit text (e.g. "5.6 ml", "30g", "100 ML", "12 bottle")
  const match = raw.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
  if (match) {
    const val = match[1];
    const unitPart = (match[2] || '').trim();
    if (!unitPart) {
      return { size_value: val, size_unit: '', custom_size_unit: '', size: val };
    }
    const standard = normalizeStandardUnit(unitPart);
    if (standard && standard !== 'custom') {
      return {
        size_value: val,
        size_unit: standard,
        custom_size_unit: '',
        size: `${val} ${standard}`
      };
    }
    return {
      size_value: val,
      size_unit: 'custom',
      custom_size_unit: unitPart,
      size: `${val} ${unitPart}`
    };
  }

  // Non-numeric fallback -> treat as custom unit text
  const standardOnly = normalizeStandardUnit(raw);
  if (standardOnly && standardOnly !== 'custom') {
    return { size_value: '', size_unit: standardOnly, custom_size_unit: '', size: standardOnly };
  }
  return {
    size_value: '',
    size_unit: 'custom',
    custom_size_unit: raw,
    size: raw
  };
}

/**
 * Structured Net Quantity Unit Master & Helpers
 * Units: PCS, KG, G, L, ML, Box, Pack, Set, Pair, Dozen, Custom Unit
 */
export const NET_QUANTITY_UNIT_GROUPS = [
  {
    group: 'Count & Packaging',
    units: [
      { id: 'PCS', label: 'PCS' },
      { id: 'Box', label: 'Box' },
      { id: 'Pack', label: 'Pack' },
      { id: 'Set', label: 'Set' },
      { id: 'Pair', label: 'Pair' },
      { id: 'Dozen', label: 'Dozen' }
    ]
  },
  {
    group: 'Weight & Volume',
    units: [
      { id: 'KG', label: 'KG' },
      { id: 'G', label: 'G' },
      { id: 'L', label: 'L' },
      { id: 'ML', label: 'ML' }
    ]
  },
  {
    group: 'Custom',
    units: [
      { id: 'custom', label: 'Custom Unit' }
    ]
  }
];

const NET_QTY_STANDARD_UNITS = NET_QUANTITY_UNIT_GROUPS
  .filter(g => g.group !== 'Custom')
  .flatMap(g => g.units.map(u => u.id));

const NET_QTY_UNIT_MAP = new Map([
  ...NET_QTY_STANDARD_UNITS.map(u => [u.toLowerCase(), u]),
  ['pc', 'PCS'],
  ['piece', 'PCS'],
  ['pieces', 'PCS'],
  ['gms', 'G'],
  ['gm', 'G'],
  ['gram', 'G'],
  ['grams', 'G'],
  ['kgs', 'KG'],
  ['ltr', 'L'],
  ['litre', 'L'],
  ['litres', 'L']
]);

export function normalizeNetQuantityUnit(rawUnit) {
  if (!rawUnit) return '';
  const clean = String(rawUnit).trim();
  if (!clean) return '';
  if (clean.toLowerCase() === 'custom') return 'custom';
  return NET_QTY_UNIT_MAP.get(clean.toLowerCase()) || '';
}

export function formatNetQuantity({ net_qty_value, net_qty_unit, custom_net_qty_unit, netQty } = {}) {
  const val = String(net_qty_value ?? '').trim();
  const rawUnit = String(net_qty_unit ?? '').trim();
  const custom = String(custom_net_qty_unit ?? '').trim();

  if (val) {
    if (rawUnit === 'custom') {
      return custom ? `${val} ${custom}` : val;
    }
    const std = normalizeNetQuantityUnit(rawUnit);
    if (std) return `${val} ${std}`;
    if (rawUnit) return `${val} ${rawUnit}`;
    return val;
  }

  if (rawUnit === 'custom' && custom) return custom;
  if (rawUnit && rawUnit !== 'custom') return normalizeNetQuantityUnit(rawUnit) || rawUnit;
  return String(netQty ?? '').trim();
}

export function parseNetQuantity(rawStr, explicitVal = '', explicitUnit = '', explicitCustom = '') {
  const valStr = String(explicitVal ?? '').trim();
  const unitStr = String(explicitUnit ?? '').trim();
  const customStr = String(explicitCustom ?? '').trim();

  if (valStr || unitStr || customStr) {
    const std = normalizeNetQuantityUnit(unitStr);
    const resolvedUnit = unitStr === 'custom' ? 'custom' : (std || (unitStr ? 'custom' : ''));
    const resolvedCustom = resolvedUnit === 'custom' ? (customStr || (std ? '' : unitStr)) : '';
    return {
      net_qty_value: valStr,
      net_qty_unit: resolvedUnit,
      custom_net_qty_unit: resolvedCustom,
      netQty: formatNetQuantity({
        net_qty_value: valStr,
        net_qty_unit: resolvedUnit,
        custom_net_qty_unit: resolvedCustom
      })
    };
  }

  const raw = String(rawStr ?? '').trim();
  if (!raw) {
    return { net_qty_value: '', net_qty_unit: '', custom_net_qty_unit: '', netQty: '' };
  }

  const match = raw.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z%]+.*)?$/);
  if (match) {
    const val = match[1];
    const unitPart = (match[2] || '').trim();
    if (!unitPart) {
      return { net_qty_value: val, net_qty_unit: '', custom_net_qty_unit: '', netQty: val };
    }
    const std = normalizeNetQuantityUnit(unitPart);
    if (std && std !== 'custom') {
      return {
        net_qty_value: val,
        net_qty_unit: std,
        custom_net_qty_unit: '',
        netQty: `${val} ${std}`
      };
    }
    return {
      net_qty_value: val,
      net_qty_unit: 'custom',
      custom_net_qty_unit: unitPart,
      netQty: `${val} ${unitPart}`
    };
  }

  const stdOnly = normalizeNetQuantityUnit(raw);
  if (stdOnly && stdOnly !== 'custom') {
    return { net_qty_value: '', net_qty_unit: stdOnly, custom_net_qty_unit: '', netQty: stdOnly };
  }
  return {
    net_qty_value: '',
    net_qty_unit: 'custom',
    custom_net_qty_unit: raw,
    netQty: raw
  };
}

