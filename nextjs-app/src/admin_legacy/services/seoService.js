import { supabase } from '../config/supabase.js';
import { captureAdminError } from '../utils/errorReporter.js';

const SEO_CACHE_KEY = 'salbeau_seo_config_cache_v1';
const SEO_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes intelligent TTL

export const DEFAULT_SEO_CONFIG = {
  global: {
    siteName: 'Salbeau',
    defaultTitle: 'Salbeau — Your Beauty. Your Choice. Your Salbeau.',
    defaultDescription:
      'Discover authentic beauty, skincare, makeup, haircare, fragrance and personal care products across top brands on the Salbeau platform.',
    defaultKeywords:
      'Salbeau, beauty shopping app, makeup, skincare, haircare, fragrance, personal care, beauty brands, B2B salon supplies',
    siteUrl: 'https://salbeau.com',
    defaultOgImage: '/Logo.png',
    twitterHandle: '@salbeaubeauty',
    defaultRobots: 'index, follow'
  },
  pages: {
    home: {
      label: 'Homepage',
      slug: '/',
      title: 'Salbeau — Your Beauty. Your Choice. Your Salbeau.',
      description:
        'Explore curated makeup, skincare, haircare, fragrance and personal care essentials from trusted beauty brands on Salbeau.',
      keywords: 'Salbeau, beauty store, makeup app, skincare, haircare, fragrance',
      canonicalUrl: 'https://salbeau.com/',
      ogImage: '/Logo.png',
      robots: 'index, follow'
    },
    about: {
      label: 'About Salbeau',
      slug: '/#about',
      title: 'About Salbeau — Curated Beauty & Salon Commerce Platform',
      description:
        'Learn how Salbeau connects beauty shoppers, salons, makeup artists and beauticians with authentic cosmetics and personal care brands.',
      keywords: 'About Salbeau, beauty platform, salon wholesale, authentic cosmetics',
      canonicalUrl: 'https://salbeau.com/#about',
      ogImage: '/landing/about_products.png',
      robots: 'index, follow'
    },
    services: {
      label: 'Beauty Categories & Services',
      slug: '/#services',
      title: 'Beauty Categories — Makeup, Skincare, Haircare & Fragrance | Salbeau',
      description:
        'Browse Makeup, Skincare, Haircare, Fragrance, Personal Care and Top Beauty Brands tailored for retail and professional buyers.',
      keywords: 'makeup, skincare, haircare, fragrance, personal care, beauty brands',
      canonicalUrl: 'https://salbeau.com/#services',
      ogImage: '/landing/service_makeup.png',
      robots: 'index, follow'
    },
    appDownload: {
      label: 'Mobile App Download',
      slug: '/#download',
      title: 'Download the Salbeau Mobile App — Android & iOS Beauty Shopping',
      description:
        'Get the Salbeau mobile app for fast beauty shopping, shade selection, B2B salon pricing and real-time order tracking.',
      keywords: 'Salbeau app download, beauty shopping Android app, Play Store Salbeau',
      canonicalUrl: 'https://salbeau.com/#download',
      ogImage: '/landing/download_phones.png',
      robots: 'index, follow'
    },
    contact: {
      label: 'Contact & Support',
      slug: '/#contact',
      title: 'Contact Salbeau — Customer Care & Business Inquiries',
      description:
        'Reach the Salbeau support team for retail orders, salon B2B verification, brand partnerships and store locations.',
      keywords: 'Contact Salbeau, Salbeau customer support, Visakhapatnam beauty store',
      canonicalUrl: 'https://salbeau.com/#contact',
      ogImage: '/Logo.png',
      robots: 'index, follow'
    }
  },
  entities: {
    categories: {},
    subcategories: {},
    products: {},
    brands: {}
  },
  sitemap: {
    includeCategories: true,
    includeBrands: true,
    includeProducts: true,
    defaultChangeFreq: 'weekly',
    defaultPriority: '0.8'
  }
};

let memoryCache = null;
let memoryCacheAt = 0;

function mergeSeoConfig(raw = {}) {
  return {
    global: { ...DEFAULT_SEO_CONFIG.global, ...(raw.global || raw.global_config || {}) },
    pages: Object.keys(DEFAULT_SEO_CONFIG.pages).reduce((acc, key) => {
      acc[key] = {
        ...DEFAULT_SEO_CONFIG.pages[key],
        ...((raw.pages || raw.page_configs || {})[key] || {})
      };
      return acc;
    }, {}),
    entities: {
      categories: { ...((raw.entities || raw.entity_overrides || {}).categories || {}) },
      subcategories: { ...((raw.entities || raw.entity_overrides || {}).subcategories || {}) },
      products: { ...((raw.entities || raw.entity_overrides || {}).products || {}) },
      brands: { ...((raw.entities || raw.entity_overrides || {}).brands || {}) }
    },
    sitemap: { ...DEFAULT_SEO_CONFIG.sitemap, ...(raw.sitemap || raw.sitemap_config || {}) },
    updatedAt: raw.updated_at || raw.updatedAt || null
  };
}

export function invalidateSeoCache() {
  memoryCache = null;
  memoryCacheAt = 0;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(SEO_CACHE_KEY);
    } catch (_) {}
  }
}

export async function fetchSeoConfig({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && memoryCache && now - memoryCacheAt < SEO_CACHE_TTL_MS) {
    return memoryCache;
  }

  if (!forceRefresh && typeof window !== 'undefined' && window.localStorage) {
    try {
      const cachedRaw = window.localStorage.getItem(SEO_CACHE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (parsed?.data && parsed?.cachedAt && now - parsed.cachedAt < SEO_CACHE_TTL_MS) {
          memoryCache = mergeSeoConfig(parsed.data);
          memoryCacheAt = parsed.cachedAt;
          return memoryCache;
        }
      }
    } catch (_) {}
  }

  try {
    const { data, error } = await supabase
      .from('seo_settings')
      .select('global_config, page_configs, entity_overrides, sitemap_config, updated_at')
      .eq('id', 'global')
      .maybeSingle();

    if (!error && data) {
      const merged = mergeSeoConfig(data);
      memoryCache = merged;
      memoryCacheAt = now;
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(SEO_CACHE_KEY, JSON.stringify({ data: merged, cachedAt: now }));
        } catch (_) {}
      }
      return merged;
    }

    // Fallback: check store_settings table if migration 029 is not yet applied
    const { data: fallbackRow } = await supabase
      .from('store_settings')
      .select('value')
      .eq('key', 'seo_config')
      .maybeSingle();

    if (fallbackRow?.value) {
      const parsedVal = typeof fallbackRow.value === 'string' ? JSON.parse(fallbackRow.value) : fallbackRow.value;
      const merged = mergeSeoConfig(parsedVal);
      memoryCache = merged;
      memoryCacheAt = now;
      return merged;
    }
  } catch (err) {
    captureAdminError({
      module: 'seoService',
      screen: 'fetchSeoConfig',
      functionality: 'supabase_read',
      severity: 'warn',
      message: err?.message || 'Failed fetching SEO settings, using defaults',
      error: err
    });
  }

  return mergeSeoConfig({});
}

export async function saveSeoConfig(config, updatedBy = 'admin') {
  const normalized = mergeSeoConfig(config);
  const payload = {
    id: 'global',
    global_config: normalized.global,
    page_configs: normalized.pages,
    entity_overrides: normalized.entities,
    sitemap_config: normalized.sitemap,
    updated_by: updatedBy,
    updated_at: new Date().toISOString()
  };

  let savedToDb = false;
  let dbError = null;

  try {
    const { error } = await supabase.from('seo_settings').upsert(payload, { onConflict: 'id' });
    if (!error) {
      savedToDb = true;
    } else {
      dbError = error;
    }
  } catch (err) {
    dbError = err;
  }

  if (!savedToDb) {
    try {
      const { error: fallbackErr } = await supabase.from('store_settings').upsert(
        {
          key: 'seo_config',
          value: JSON.stringify(normalized),
          updated_at: new Date().toISOString()
        },
        { onConflict: 'key' }
      );
      if (!fallbackErr) {
        savedToDb = true;
        dbError = null;
      }
    } catch (err) {
      dbError = err;
    }
  }

  invalidateSeoCache();
  memoryCache = normalized;
  memoryCacheAt = Date.now();
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(SEO_CACHE_KEY, JSON.stringify({ data: normalized, cachedAt: memoryCacheAt }));
    } catch (_) {}
  }

  if (!savedToDb && dbError) {
    captureAdminError({
      module: 'seoService',
      screen: 'SeoManagementPage',
      functionality: 'saveSeoConfig',
      severity: 'error',
      message: dbError?.message || 'Failed to persist SEO config to database',
      error: dbError
    });
    throw dbError;
  }

  return normalized;
}

function upsertMetaTag(attrName, attrValue, content) {
  if (typeof document === 'undefined' || !content) return;
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href) {
  if (typeof document === 'undefined' || !href) return;
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(id, data) {
  if (typeof document === 'undefined' || !data) return;
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('script');
    el.id = id;
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

export function applyDocumentSeo({
  title,
  description,
  keywords,
  canonicalUrl,
  ogImage,
  robots = 'index, follow',
  twitterHandle = '@salbeaubeauty',
  siteName = 'Salbeau',
  isPrivateRoute = false,
  structuredData = null
} = {}) {
  if (typeof document === 'undefined') return;

  if (isPrivateRoute) {
    document.title = title || 'Salbeau Executive Console';
    upsertMetaTag('name', 'robots', 'noindex, nofollow');
    upsertMetaTag('name', 'googlebot', 'noindex, nofollow');
    return;
  }

  const finalTitle = title || DEFAULT_SEO_CONFIG.global.defaultTitle;
  const finalDesc = description || DEFAULT_SEO_CONFIG.global.defaultDescription;
  const finalKeywords = keywords || DEFAULT_SEO_CONFIG.global.defaultKeywords;
  const finalCanonical = canonicalUrl || (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : DEFAULT_SEO_CONFIG.global.siteUrl);
  const finalOgImage = ogImage || DEFAULT_SEO_CONFIG.global.defaultOgImage;

  document.title = finalTitle;
  upsertMetaTag('name', 'description', finalDesc);
  upsertMetaTag('name', 'keywords', finalKeywords);
  upsertMetaTag('name', 'robots', robots);
  upsertMetaTag('name', 'googlebot', robots);
  upsertCanonicalLink(finalCanonical);

  upsertMetaTag('property', 'og:title', finalTitle);
  upsertMetaTag('property', 'og:description', finalDesc);
  upsertMetaTag('property', 'og:type', 'website');
  upsertMetaTag('property', 'og:url', finalCanonical);
  upsertMetaTag('property', 'og:site_name', siteName);
  upsertMetaTag('property', 'og:image', finalOgImage);

  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:site', twitterHandle);
  upsertMetaTag('name', 'twitter:title', finalTitle);
  upsertMetaTag('name', 'twitter:description', finalDesc);
  upsertMetaTag('name', 'twitter:image', finalOgImage);

  if (structuredData) {
    upsertJsonLd('salbeau-structured-data', structuredData);
  }
}

export function generateSitemapXml(seoConfig, { categories = [], brands = [], products = [] } = {}) {
  const cfg = mergeSeoConfig(seoConfig);
  const baseUrl = (cfg.global.siteUrl || 'https://salbeau.com').replace(/\/+$/, '');
  const freq = cfg.sitemap.defaultChangeFreq || 'weekly';
  const priority = cfg.sitemap.defaultPriority || '0.8';
  const today = new Date().toISOString().split('T')[0];

  const urls = [
    { loc: `${baseUrl}/`, priority: '1.0', changefreq: 'daily' },
    ...Object.values(cfg.pages)
      .filter((p) => p.slug && p.slug !== '/' && (!p.robots || !p.robots.includes('noindex')))
      .map((p) => ({
        loc: p.canonicalUrl || `${baseUrl}${p.slug}`,
        priority,
        changefreq: freq
      }))
  ];

  if (cfg.sitemap.includeCategories) {
    categories
      .filter((c) => c && (c.name || c.title))
      .slice(0, 100)
      .forEach((c) => {
        const slug = encodeURIComponent(String(c.slug || c.name || c.title).toLowerCase().replace(/\s+/g, '-'));
        urls.push({ loc: `${baseUrl}/#category-${slug}`, priority: '0.7', changefreq: freq });
      });
  }

  if (cfg.sitemap.includeBrands) {
    brands
      .filter((b) => b && b.enabled !== false && b.name)
      .slice(0, 100)
      .forEach((b) => {
        const slug = encodeURIComponent(String(b.slug || b.name).toLowerCase().replace(/\s+/g, '-'));
        urls.push({ loc: `${baseUrl}/#brand-${slug}`, priority: '0.7', changefreq: freq });
      });
  }

  if (cfg.sitemap.includeProducts) {
    products
      .filter((p) => p && p.active !== false && p.name)
      .slice(0, 200)
      .forEach((p) => {
        const slug = encodeURIComponent(String(p.slug || p.name || p.id).toLowerCase().replace(/\s+/g, '-'));
        urls.push({ loc: `${baseUrl}/#product-${slug}`, priority: '0.6', changefreq: freq });
      });
  }

  const escapeXml = (str) =>
    String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map(
      (u) =>
        `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
    ),
    '</urlset>'
  ].join('\n');
}
