/**
 * Salbeau Centralized Product Master — Channel Visibility & Flexible Purchase Options Engine
 * Supports Single Piece, Packs, Boxes, Cartons, Cases, Bundles, Combos, Sets, Kits & Custom Options
 * with independent B2B / B2C pricing, minimum purchase quantities, and quantity multiples.
 */

export const BASE_SELLING_UNITS = ['Piece', 'Pack', 'Box', 'Carton'];

export const PURCHASE_OPTION_PRESETS = [
  { id: 'single_piece', label: 'Single Piece', qty: 1, unit: 'Piece' },
  { id: 'single_unit', label: 'Single Unit', qty: 1, unit: 'Unit' },
  { id: 'single_pack', label: 'Single Pack', qty: 1, unit: 'Pack' },
  { id: 'pack_2', label: 'Pack of 2', qty: 2, unit: 'Pack' },
  { id: 'pack_3', label: 'Pack of 3', qty: 3, unit: 'Pack' },
  { id: 'pack_4', label: 'Pack of 4', qty: 4, unit: 'Pack' },
  { id: 'pack_5', label: 'Pack of 5', qty: 5, unit: 'Pack' },
  { id: 'pack_10', label: 'Pack of 10', qty: 10, unit: 'Pack' },
  { id: 'multipack', label: 'Multipack', qty: 6, unit: 'Multipack' },
  { id: 'box', label: 'Box', qty: 12, unit: 'Box' },
  { id: 'carton', label: 'Carton', qty: 24, unit: 'Carton' },
  { id: 'case', label: 'Case', qty: 48, unit: 'Case' },
  { id: 'bundle', label: 'Bundle', qty: 3, unit: 'Bundle' },
  { id: 'combo', label: 'Combo', qty: 2, unit: 'Combo' },
  { id: 'set', label: 'Set', qty: 4, unit: 'Set' },
  { id: 'kit', label: 'Kit', qty: 5, unit: 'Kit' },
  { id: 'custom', label: 'Custom Format', qty: 1, unit: 'Unit' }
];

export const CHANNEL_OPTIONS = [
  { id: 'both', label: 'Both B2B & B2C' },
  { id: 'b2b', label: 'B2B Only (Salons, Artists, Beauticians)' },
  { id: 'b2c', label: 'B2C Only (Retail Customers)' }
];

export function isB2BUserRole(role) {
  return ['salon', 'makeup_artist', 'beautician'].includes(String(role || 'general').toLowerCase());
}

export function calculateOptionTotalPrice(unitPrice, unitsPerOption = 1) {
  const unitVal = Math.max(0, Number(unitPrice || 0));
  const qtyVal = Math.max(1, Number(unitsPerOption || 1));
  return Math.round(unitVal * qtyVal * 100) / 100;
}

export function normalizePurchaseOption(opt, idx = 0) {
  return {
    id: opt?.id || `po_${Date.now()}_${idx}`,
    optionType: opt?.optionType || 'single_piece',
    optionName: String(opt?.optionName || 'Single Piece').trim(),
    quantityIncluded: Math.max(1, Number(opt?.quantityIncluded || 1)),
    unit: String(opt?.unit || 'Piece').trim(),
    baseUnitType: String(opt?.baseUnitType || 'Piece').trim(),
    b2cPrice: Number(opt?.b2cPrice ?? opt?.price ?? 0),
    b2bPrice: Number(opt?.b2bPrice ?? opt?.b2cPrice ?? opt?.price ?? 0),
    b2cPriceOverridden: Boolean(opt?.b2cPriceOverridden),
    b2bPriceOverridden: Boolean(opt?.b2bPriceOverridden),
    channelAvailability: ['both', 'b2b', 'b2c'].includes(opt?.channelAvailability) ? opt.channelAvailability : 'both',
    minPurchaseQty: Math.max(1, Number(opt?.minPurchaseQty || 1)),
    qtyMultiple: Math.max(1, Number(opt?.qtyMultiple || 1)),
    variantSku: String(opt?.variantSku || '').trim()
  };
}

export function isProductVisibleInChannel(product, userRole = 'general') {
  if (!product) return false;
  const b2b = isB2BUserRole(userRole);
  const cv = String(product.channelVisibility || product.channel_visibility || 'both').toLowerCase();
  if (cv === 'b2b') return b2b;
  if (cv === 'b2c') return !b2b;
  if (b2b && product.b2bEnabled === false) return false;
  if (!b2b && product.b2cEnabled === false) return false;
  return true;
}

export function getVisiblePurchaseOptionsForUser(product, userRole = 'general') {
  const b2b = isB2BUserRole(userRole);
  const raw = Array.isArray(product?.purchaseOptions)
    ? product.purchaseOptions
    : (Array.isArray(product?.purchase_options) ? product.purchase_options : []);

  return raw
    .map((o, idx) => normalizePurchaseOption(o, idx))
    .filter(o => {
      if (o.channelAvailability === 'both') return true;
      return b2b ? o.channelAvailability === 'b2b' : o.channelAvailability === 'b2c';
    })
    .map(o => ({
      ...o,
      effectivePrice: b2b ? (o.b2bPrice > 0 ? o.b2bPrice : o.b2cPrice) : o.b2cPrice
    }));
}

export function validatePurchaseQuantity(option, qty) {
  const n = Number(qty || 0);
  if (isNaN(n) || n <= 0) return { valid: false, error: 'Quantity must be greater than 0.' };
  const min = Math.max(1, Number(option?.minPurchaseQty || 1));
  const mult = Math.max(1, Number(option?.qtyMultiple || 1));
  if (n < min) return { valid: false, error: `Minimum purchase quantity is ${min}.` };
  if (n % mult !== 0) return { valid: false, error: `Quantity must be a multiple of ${mult}.` };
  return { valid: true };
}
