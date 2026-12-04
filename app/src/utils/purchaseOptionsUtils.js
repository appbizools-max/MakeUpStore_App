/**
 * Mobile App Purchase Options & Channel Visibility Utilities
 */

export function isB2BUserRole(role) {
  return ['salon', 'artist', 'makeup_artist', 'beautician'].includes(String(role || 'general').toLowerCase().trim());
}

export function isProductVisibleInChannel(product, userRole = 'general') {
  if (!product) return false;
  const b2b = isB2BUserRole(userRole);
  const cv = String(product.channelVisibility || product.channel_visibility || 'both').toLowerCase();
  if (cv === 'b2b') return b2b;
  if (cv === 'b2c') return !b2b;
  if (b2b && (product.b2bEnabled === false || product.b2b_enabled === false)) return false;
  if (!b2b && (product.b2cEnabled === false || product.b2c_enabled === false)) return false;
  return true;
}

export function getVisiblePurchaseOptionsForUser(product, userRole = 'general') {
  const b2b = isB2BUserRole(userRole);
  const raw = Array.isArray(product?.purchaseOptions)
    ? product.purchaseOptions
    : (Array.isArray(product?.purchase_options) ? product.purchase_options : []);

  return raw
    .filter(o => {
      const ca = String(o?.channelAvailability || 'both').toLowerCase();
      if (ca === 'both') return true;
      return b2b ? ca === 'b2b' : ca === 'b2c';
    })
    .map((o, idx) => {
      const b2cPrice = Number(o.b2cPrice ?? o.price ?? 0);
      const rawB2bPrice = Number(o.b2bPrice ?? b2cPrice);
      const effectiveB2bPrice = b2b ? rawB2bPrice : b2cPrice;
      return {
        id: o.id || `po_${idx}`,
        optionType: o.optionType || 'single_piece',
        optionName: o.optionName || 'Single Piece',
        quantityIncluded: Math.max(1, Number(o.quantityIncluded || 1)),
        unit: o.unit || 'Piece',
        b2cPrice,
        b2bPrice: effectiveB2bPrice,
        effectivePrice: b2b ? (effectiveB2bPrice > 0 ? effectiveB2bPrice : b2cPrice) : b2cPrice,
        channelAvailability: o.channelAvailability || 'both',
        minPurchaseQty: Math.max(1, Number(o.minPurchaseQty || 1)),
        qtyMultiple: Math.max(1, Number(o.qtyMultiple || 1)),
        variantSku: o.variantSku || ''
      };
    });
}
