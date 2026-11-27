import { supabase, supabaseAdmin } from '../config/supabase.js';

export const BANNER_LAYERS = [
  {
    id: 'hero',
    label: 'Layer 1 — Hero Banner',
    shortLabel: 'Hero',
    recommendedSize: '1080 × 500 px',
    aspectRatio: '2.16:1',
    description: 'Large full-width hero carousel at the top of the homepage'
  },
  {
    id: 'promotional',
    label: 'Layer 2 — Promotional Banner',
    shortLabel: 'Promotional',
    recommendedSize: '1080 × 650 px',
    aspectRatio: '1.66:1',
    description: 'Medium promotional carousel & campaign highlight cards'
  },
  {
    id: 'category',
    label: 'Layer 3 — Category Banner',
    shortLabel: 'Category',
    recommendedSize: '700 × 900 px',
    aspectRatio: '0.78:1',
    description: 'Vertical category spotlight cards in horizontal scroll'
  },
  {
    id: 'small_promo',
    label: 'Layer 4 — Small Promotional Banner',
    shortLabel: 'Small Promo',
    recommendedSize: '1080 × 450 px',
    aspectRatio: '2.4:1',
    description: 'Compact two-column promotional strip'
  },
  {
    id: 'featured',
    label: 'Layer 5 — Featured Campaign Banner',
    shortLabel: 'Featured',
    recommendedSize: '1080 × 800 px',
    aspectRatio: '1.35:1',
    description: 'Featured collection & high-impact campaign spotlight'
  }
];

export const BANNER_TYPES = BANNER_LAYERS;

export const AUDIENCE_OPTIONS = [
  { id: 'both', label: 'Both (B2B & B2C)' },
  { id: 'b2b', label: 'B2B Only (Salons, Artists, Beauticians)' },
  { id: 'b2c', label: 'B2C Only (Retail Customers)' }
];

export const DESTINATION_TYPES = [
  { id: 'CATEGORY', label: 'Category' },
  { id: 'SUBCATEGORY', label: 'Subcategory' },
  { id: 'BRAND', label: 'Brand' },
  { id: 'PRODUCT', label: 'Product' },
  { id: 'COLLECTION', label: 'Product Collection' },
  { id: 'SPECIAL_OFFER', label: 'Special Offer' },
  { id: 'BOGO', label: 'Buy 1 Get 1 (BOGO)' },
  { id: 'INTERNAL_PAGE', label: 'Internal App Page' },
  { id: 'CUSTOM_URL', label: 'Custom URL' }
];

export const OFFER_TYPES = [
  { id: 'bogo', label: 'Buy 1 Get 1 Free (BOGO)', buyQty: 1, getQty: 1 },
  { id: 'buy_2_get_1', label: 'Buy 2 Get 1 Free', buyQty: 2, getQty: 1 },
  { id: 'percent_discount', label: 'Percentage Discount (%)', buyQty: 1, getQty: 0 },
  { id: 'flat_discount', label: 'Flat Discount (₹)', buyQty: 1, getQty: 0 },
  { id: 'other', label: 'Other Promotional Campaign', buyQty: 1, getQty: 0 }
];

const LOCAL_STORAGE_KEY = 'salbeau_central_banners';
const DB_CONFIG_ID = 'app_central_banners_master';
const DB_HOME_CONFIG_ID = 'app_home_banners';
const DB_BACKUP_ID = 'app_banners_backup_snapshot';

export const DEFAULT_CENTRAL_BANNERS = [
  {
    id: 'banner_2',
    name: 'Healthy Skin, Happier You',
    title: 'Healthy Skin, Happier You',
    subtitle: 'Salon-grade skincare for everyday radiant results',
    layer: 'hero',
    bannerType: 'hero',
    audience: 'both',
    status: 'published',
    ctaText: 'Shop Skincare →',
    destinationType: 'CATEGORY',
    destinationId: 'Skin Care',
    categoryId: 'Skin Care',
    categoryName: 'Skin Care',
    imageUrl: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/products/home-banners/banner_2.jpg',
    mobileImageUrl: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/products/home-banners/banner_2.jpg',
    displayOrder: 1,
    autoplay: true,
    autoplayDuration: 3600,
    showPagination: true,
    isActive: true
  },
  {
    id: 'banner_3',
    name: 'Bold Looks, Brighter Days',
    title: 'Bold Looks, Brighter Days',
    subtitle: 'Premium makeup for salon-perfect finish',
    layer: 'hero',
    bannerType: 'hero',
    audience: 'b2c',
    status: 'published',
    ctaText: 'Explore Makeup →',
    destinationType: 'CATEGORY',
    destinationId: 'Makeup',
    categoryId: 'Makeup',
    categoryName: 'Makeup',
    imageUrl: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/products/home-banners/banner_3.jpg',
    mobileImageUrl: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/products/home-banners/banner_3.jpg',
    displayOrder: 2,
    autoplay: true,
    autoplayDuration: 3600,
    showPagination: true,
    isActive: true
  },
  {
    id: 'banner_5',
    name: 'Pro Wholesale Rates',
    title: 'Autumn Glamour & Glass Glow',
    subtitle: 'Up to 35% wholesale pricing for verified salon pros & artists',
    layer: 'hero',
    bannerType: 'hero',
    audience: 'b2b',
    status: 'published',
    ctaText: 'Explore Pro Rates →',
    destinationType: 'CATEGORY',
    destinationId: 'Makeup',
    categoryId: 'Makeup',
    categoryName: 'Makeup',
    imageUrl: 'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?w=1200&auto=format&fit=crop&q=80',
    mobileImageUrl: 'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 3,
    autoplay: true,
    autoplayDuration: 3600,
    showPagination: true,
    isActive: true
  }
];

/**
 * Computes live schedule status: 'active' | 'scheduled' | 'expired' | 'inactive' | 'draft'
 */
export function computeBannerLifecycleStatus(banner, nowMs = Date.now()) {
  if (!banner) return 'inactive';
  if (banner.status === 'draft') return 'draft';
  if (banner.isActive === false) return 'inactive';

  if (banner.startDate) {
    const startISO = `${banner.startDate}T${banner.startTime || '00:00'}:00`;
    const startMs = new Date(startISO).getTime();
    if (!isNaN(startMs) && nowMs < startMs) return 'scheduled';
  }

  if (banner.endDate) {
    const endISO = `${banner.endDate}T${banner.endTime || '23:59'}:59`;
    const endMs = new Date(endISO).getTime();
    if (!isNaN(endMs) && nowMs > endMs) return 'expired';
  }

  return 'active';
}

export function isBannerVisibleForAudience(banner, userRole = 'general', nowMs = Date.now()) {
  if (computeBannerLifecycleStatus(banner, nowMs) !== 'active') return false;
  const aud = String(banner.audience || 'both').toLowerCase();
  if (aud === 'both' || aud === 'all') return true;
  const isB2B = ['salon', 'makeup_artist', 'beautician'].includes(String(userRole || 'general').toLowerCase());
  return isB2B ? aud === 'b2b' : aud === 'b2c';
}

export function normalizeBannerRecord(b, idx = 0) {
  const layer = b.layer || (b.bannerType && b.bannerType !== 'home' ? b.bannerType : 'hero');
  return {
    ...b,
    id: b.id || `banner_${Date.now()}_${idx}`,
    name: b.name || b.title || 'Untitled Banner',
    title: b.title || b.name || '',
    subtitle: b.subtitle || '',
    description: b.description || '',
    layer,
    bannerType: layer,
    audience: b.audience || 'both',
    status: b.status || 'published',
    isActive: b.isActive !== false,
    displayOrder: Number(b.displayOrder ?? idx + 1),
    autoplay: b.autoplay !== false,
    autoplayDuration: Number(b.autoplayDuration ?? 3600),
    showPagination: b.showPagination !== false,
    destinationType: b.destinationType || 'CATEGORY',
    destinationId: b.destinationId || b.categoryId || b.categoryName || '',
    offerConfig: b.offerConfig || null
  };
}

export async function fetchAllCentralBanners() {
  const client = supabaseAdmin || supabase;
  let banners = null;

  try {
    const { data: brandConfig } = await client
      .from('brands')
      .select('logo')
      .eq('id', DB_CONFIG_ID)
      .maybeSingle();

    if (brandConfig?.logo) {
      const parsed = JSON.parse(brandConfig.logo);
      if (Array.isArray(parsed)) banners = parsed;
    }

    if (banners === null) {
      const { data: legacyRow } = await client
        .from('brands')
        .select('logo')
        .eq('id', DB_HOME_CONFIG_ID)
        .maybeSingle();
      if (legacyRow?.logo) {
        const parsedLegacy = JSON.parse(legacyRow.logo);
        if (Array.isArray(parsedLegacy)) banners = parsedLegacy;
      }
    }
  } catch (err) {
    console.warn('Error fetching central banners:', err);
  }

  if (banners === null && typeof localStorage !== 'undefined') {
    try {
      const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (cached) {
        const parsedCache = JSON.parse(cached);
        if (Array.isArray(parsedCache)) banners = parsedCache;
      }
    } catch (_) { }
  }

  const finalList = (banners !== null ? banners : DEFAULT_CENTRAL_BANNERS)
    .map((b, i) => normalizeBannerRecord(b, i))
    .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));

  if (typeof localStorage !== 'undefined') {
    try { localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(finalList)); } catch (_) { }
  }

  return finalList;
}

export async function saveCentralBannersMaster(bannersArray) {
  const normalized = (bannersArray || [])
    .map((b, i) => normalizeBannerRecord(b, i))
    .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
    } catch (_) { }
  }

  const client = supabaseAdmin || supabase;
  const serialized = JSON.stringify(normalized);
  const nowISO = new Date().toISOString();

  // 1. Primary central master record (triggers Supabase Realtime in Mobile App)
  const { error } = await client.from('brands').upsert({
    id: DB_CONFIG_ID,
    name: 'Salbeau Central Banners Master',
    logo: serialized,
    enabled: false,
    sort_order: 9999,
    updated_at: nowISO
  }, { onConflict: 'id' });

  // 2. Mirror active banners to app_home_banners for full backward compatibility
  const activeHome = normalized.filter(b => computeBannerLifecycleStatus(b) === 'active');
  try {
    await client.from('brands').upsert({
      id: DB_HOME_CONFIG_ID,
      name: 'App Home Banners',
      logo: JSON.stringify(activeHome),
      enabled: false,
      sort_order: 9998,
      updated_at: nowISO
    }, { onConflict: 'id' });

    await client.from('brands').upsert({
      id: DB_BACKUP_ID,
      name: 'App Banners Backup Snapshot',
      logo: serialized,
      enabled: false,
      sort_order: 9997,
      updated_at: nowISO
    }, { onConflict: 'id' });
  } catch (_) { }

  // 3. Sync BOGO / Special Offer rules to public.bogo_offers table
  try {
    const offerRows = normalized
      .filter(b => (b.destinationType === 'BOGO' || b.destinationType === 'SPECIAL_OFFER') && b.offerConfig)
      .map(b => ({
        id: `offer_${b.id}`,
        banner_id: b.id,
        title: b.offerConfig.offerTitle || b.title || b.name,
        offer_type: b.offerConfig.offerType || 'bogo',
        buy_qty: Number(b.offerConfig.buyQty || 1),
        get_qty: Number(b.offerConfig.getQty || 1),
        discount_percent: Number(b.offerConfig.discountPercent || 0),
        discount_flat: Number(b.offerConfig.discountFlat || 0),
        audience: b.audience || 'both',
        applicable_product_ids: b.offerConfig.productIds || [],
        applicable_category_ids: b.offerConfig.categoryIds || [],
        applicable_brand_ids: b.offerConfig.brandIds || [],
        terms: b.offerConfig.terms || '',
        start_date: b.offerConfig.startDate || b.startDate || null,
        end_date: b.offerConfig.endDate || b.endDate || null,
        is_active: computeBannerLifecycleStatus(b) === 'active',
        updated_at: nowISO
      }));
    if (offerRows.length > 0) {
      await client.from('bogo_offers').upsert(offerRows, { onConflict: 'id' });
    }
  } catch (_) { }

  return { success: !error, error, banners: normalized };
}

export async function deleteBannerPermanent(bannerId, currentBanners = []) {
  const remaining = (currentBanners || []).filter(b => b.id !== bannerId);
  const res = await saveCentralBannersMaster(remaining);
  try {
    const client = supabaseAdmin || supabase;
    await client.from('bogo_offers').delete().eq('banner_id', bannerId);
  } catch (_) { }
  return { ...res, remaining };
}
