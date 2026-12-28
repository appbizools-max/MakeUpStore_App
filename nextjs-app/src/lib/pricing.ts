export type PricingRole = 'general' | 'salon' | 'artist' | 'beautician';

export interface QuantityTier {
  label: string;
  minQty: number;
  maxQty: number | null;
  additionalDiscount: number;
}

export interface PricingRulesConfig {
  roleDiscounts: Record<PricingRole, number>;
  applyToBulkUpload: boolean;
  quantityTiers: QuantityTier[];
}

export const DEFAULT_PRICING_RULES: PricingRulesConfig = {
  roleDiscounts: {
    general: 0,
    salon: 0,
    artist: 0,
    beautician: 0,
  },
  applyToBulkUpload: true,
  quantityTiers: [
    { label: '1-2 units', minQty: 1, maxQty: 2, additionalDiscount: 0 },
    { label: '3-4 units', minQty: 3, maxQty: 4, additionalDiscount: 3 },
    { label: '5-9 units', minQty: 5, maxQty: 9, additionalDiscount: 6 },
    { label: '10+ units', minQty: 10, maxQty: null, additionalDiscount: 10 },
  ],
};

export function resolveEffectiveRole(role?: string, b2bVerified?: boolean): PricingRole {
  if ((role === 'salon' || role === 'artist' || role === 'beautician') && b2bVerified) {
    return role;
  }
  return 'general';
}

export function computeUnitPrice(
  product: {
    mrp: number;
    general_price?: number;
    salon_price?: number;
    artist_price?: number;
    beautician_price?: number;
  },
  effectiveRole: PricingRole,
  quantity = 1,
  tiers: QuantityTier[] = DEFAULT_PRICING_RULES.quantityTiers
): number {
  const mrp = Number(product.mrp) || 0;
  let basePrice = Number(product.general_price) > 0 ? Number(product.general_price) : mrp;

  if (effectiveRole === 'salon' && Number(product.salon_price) > 0) {
    basePrice = Number(product.salon_price);
  } else if (effectiveRole === 'artist' && Number(product.artist_price) > 0) {
    basePrice = Number(product.artist_price);
  } else if (effectiveRole === 'beautician' && Number(product.beautician_price) > 0) {
    basePrice = Number(product.beautician_price);
  }

  if (effectiveRole === 'general' || quantity <= 1) {
    return Math.max(0, Math.round(basePrice));
  }

  let extraPct = 0;
  for (const t of tiers) {
    const min = Number(t.minQty) || 1;
    const max = t.maxQty !== null && t.maxQty !== undefined ? Number(t.maxQty) : Infinity;
    if (quantity >= min && quantity <= max) {
      extraPct = Number(t.additionalDiscount) || 0;
      break;
    }
  }

  return Math.max(0, Math.round(basePrice * (1 - extraPct / 100)));
}

/**
 * Strips B2B prices from product payloads for non-verified/general users.
 */
export function sanitizeProductForRole<T extends Record<string, unknown>>(
  product: T,
  effectiveRole: PricingRole
): T {
  if (effectiveRole !== 'general') return product;
  return {
    ...product,
    salon_price: undefined,
    artist_price: undefined,
    beautician_price: undefined,
  };
}

/**
 * Removes GST & Final MRP from product specifications before rendering.
 */
export function sanitizeSpecifications(attrs: Record<string, unknown> | null | undefined): Array<[string, string]> {
  if (!attrs || typeof attrs !== 'object') return [];
  return Object.entries(attrs)
    .filter(([k, v]) => {
      const norm = k.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!norm || norm.includes('gst') || norm === 'finalmrp') return false;
      return v !== undefined && v !== null && String(v).trim().length > 0;
    })
    .map(([k, v]) => [k, String(v).trim()]);
}
