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
