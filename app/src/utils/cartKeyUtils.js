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

  const prodId = product.id || product.parentProductId ? String(product.id || product.parentProductId) : null;
  const prodBrandId = product.brandId || product.brand_id ? String(product.brandId || product.brand_id) : null;
  const seenKeys = new Set();
  const validated = [];

  for (const s of raw) {
    if (!s || typeof s !== 'object') continue;
    if (
      s.active === false ||
      s.variantActive === false ||
      s.enabled === false ||
      s.isDeleted === true ||
      s.is_deleted === true ||
      s.inStock === false ||
      s.available === false
    ) {
      continue;
    }
    if (isPlaceholderShade(s)) continue;

    // Validate variant belongs to this product and brand when relational IDs exist
    const varProdId = s.productId || s.product_id;
    if (prodId && varProdId && String(varProdId) !== prodId) continue;
    const varBrandId = s.brandId || s.brand_id;
    if (prodBrandId && varBrandId && String(varBrandId) !== prodBrandId) continue;

    const normName = String(s.color_name || s.name || s.title || s.shade || '').trim().toLowerCase();
    const dedupeKey = normName || (s.id ? `id:${s.id}` : '') || (s.sku ? `sku:${s.sku}` : '');
    if (!dedupeKey || seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    validated.push(s);
  }

  return validated;
};

