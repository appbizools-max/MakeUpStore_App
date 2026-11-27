/**
 * Cart Key and Cart Quantity Synchronization Utilities (Purplle-style)
 * 
 * Generates uniform, collision-free cart item identifiers across:
 * - Parent products
 * - Specific shade / variant selections
 */

export const getCartKey = (productId, shade, purchaseOption = null) => {
  if (!productId) return '';
  let baseKey = String(productId);
  if (shade) {
    const shadeKey = shade.name || shade.title || shade.id || shade.sku;
    if (shadeKey) {
      baseKey = `${baseKey}_${shadeKey}`;
    }
  }
  if (purchaseOption) {
    const optKey = purchaseOption.id || purchaseOption.optionName || purchaseOption.optionType;
    if (optKey) {
      baseKey = `${baseKey}_opt_${String(optKey).replace(/\s+/g, '_')}`;
    }
  }
  return baseKey;
};

export const getCartQuantityMap = (cart = []) => {
  const map = new Map();
  if (Array.isArray(cart)) {
    for (const item of cart) {
      if (!item) continue;
      const pid = item.product?.id || item.productId;
      const key = item.id || getCartKey(pid, item.shade);
      const qty = item.quantity || 0;
      if (key) {
        map.set(key, (map.get(key) || 0) + qty);
      }
      if (pid) {
        map.set(String(pid), (map.get(String(pid)) || 0) + qty);
      }
      if (item.id && item.id !== key) {
        map.set(String(item.id), (map.get(String(item.id)) || 0) + qty);
      }
    }
  }
  return map;
};

export const isPlaceholderShade = (s) => {
  if (!s || typeof s !== 'object') return true;
  const name = String(s.color_name || s.name || s.title || s.shade || '').trim().toLowerCase();
  return (
    !name ||
    name === 'default' ||
    name === 'default shade' ||
    name === 'standard' ||
    name === 'standard formulation' ||
    name === 'n/a' ||
    name === 'non-shade' ||
    name === 'n/a (non-shade)' ||
    name === 'default variant'
  );
};

export const getSafeProductShadesList = (product) => {
  if (!product) return [];
  let raw = product.shades || product.variants;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch (e) {
      raw = [];
    }
  }
  if (!Array.isArray(raw)) return [];
  return raw.filter(s => s && s.active !== false && !s.isDeleted && !isPlaceholderShade(s));
};

