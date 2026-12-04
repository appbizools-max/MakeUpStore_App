/**
 * Salbeau Mobile App — 5-Layer Banner Filtering, Audience Targeting & BOGO Engine
 */

export function isB2BRole(role) {
  return ['salon', 'artist', 'makeup_artist', 'beautician'].includes(String(role || 'general').toLowerCase().trim());
}

export function isBannerActiveAndScheduled(banner, nowMs = Date.now()) {
  if (!banner) return false;
  if (banner.status === 'draft') return false;
  if (banner.isActive === false) return false;

  if (banner.startDate) {
    const startISO = `${banner.startDate}T${banner.startTime || '00:00'}:00`;
    const startMs = new Date(startISO).getTime();
    if (!isNaN(startMs) && nowMs < startMs) return false;
  }

  if (banner.endDate) {
    const endISO = `${banner.endDate}T${banner.endTime || '23:59'}:59`;
    const endMs = new Date(endISO).getTime();
    if (!isNaN(endMs) && nowMs > endMs) return false;
  }

  return true;
}

export function isBannerForUserAudience(banner, userRole = 'general') {
  const aud = String(banner?.audience || 'both').toLowerCase();
  if (aud === 'both' || aud === 'all' || !aud) return true;
  const b2b = isB2BRole(userRole);
  return b2b ? aud === 'b2b' : aud === 'b2c';
}

export function groupBannersByLayer(banners = [], userRole = 'general', nowMs = Date.now()) {
  const layers = {
    hero: [],
    promotional: [],
    category: [],
    small_promo: [],
    featured: []
  };

  const valid = (banners || [])
    .filter(b => b && b.id !== 'banner_1' && b.title !== 'Glow Your Own Way')
    .filter(b => isBannerActiveAndScheduled(b, nowMs) && isBannerForUserAudience(b, userRole))
    .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));

  valid.forEach(b => {
    const rawLayer = b.layer || (b.bannerType && b.bannerType !== 'home' ? b.bannerType : 'hero');
    if (layers[rawLayer]) {
      layers[rawLayer].push(b);
    } else {
      layers.hero.push(b);
    }
  });

  return layers;
}

export function extractActiveBogoOffers(banners = [], userRole = 'general', nowMs = Date.now()) {
  return (banners || [])
    .filter(b => isBannerActiveAndScheduled(b, nowMs) && isBannerForUserAudience(b, userRole))
    .filter(b => ['BOGO', 'SPECIAL_OFFER', 'OFFERS'].includes(b.destinationType) && b.offerConfig)
    .map(b => ({
      id: `offer_${b.id}`,
      bannerId: b.id,
      title: b.offerConfig.offerTitle || b.title || b.name,
      subtitle: b.subtitle || '',
      imageUrl: b.imageUrl || b.mobileImageUrl,
      offerType: b.offerConfig.offerType || 'bogo',
      buyQty: Math.max(1, Number(b.offerConfig.buyQty || 1)),
      getQty: Math.max(0, Number(b.offerConfig.getQty || 1)),
      discountPercent: Number(b.offerConfig.discountPercent || 0),
      discountFlat: Number(b.offerConfig.discountFlat || 0),
      terms: b.offerConfig.terms || '',
      endDate: b.endDate || null,
      productIds: b.offerConfig.productIds || [],
      categoryIds: b.offerConfig.categoryIds || [],
      brandIds: b.offerConfig.brandIds || []
    }));
}

/**
 * Calculates real BOGO / Promotional savings for the shopping cart
 */
export function calculateBogoCartSavings(cartItems = [], activeOffers = []) {
  if (!Array.isArray(cartItems) || cartItems.length === 0 || !Array.isArray(activeOffers) || activeOffers.length === 0) {
    return { totalDiscount: 0, appliedOffers: [] };
  }

  let totalDiscount = 0;
  const appliedOffers = [];

  activeOffers.forEach(offer => {
    if (offer.offerType === 'bogo' || offer.offerType === 'buy_2_get_1') {
      const cycle = offer.buyQty + offer.getQty;
      cartItems.forEach(item => {
        const qty = Number(item.quantity || 1);
        const unitPrice = Number(item.unitPrice || item.product?.generalPrice || item.product?.mrp || 0);
        if (qty >= cycle && unitPrice > 0) {
          const freeUnits = Math.floor(qty / cycle) * offer.getQty;
          const savings = freeUnits * unitPrice;
          if (savings > 0) {
            totalDiscount += savings;
            appliedOffers.push({ offerId: offer.id, title: offer.title, freeUnits, savings });
          }
        }
      });
    }
  });

  return { totalDiscount, appliedOffers };
}
