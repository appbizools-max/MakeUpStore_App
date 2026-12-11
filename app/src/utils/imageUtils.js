import { Image } from 'react-native';
import { supabase } from '../config/supabase.js';
import { getActiveNetworkProfile } from './networkOptimizer.js';

const MAX_PREFETCH_CACHE = 1500;
const prefetchedImageUrls = new Set();

const rememberPrefetchedUrl = (uri) => {
  if (prefetchedImageUrls.size >= MAX_PREFETCH_CACHE) {
    const oldest = prefetchedImageUrls.values().next().value;
    if (oldest !== undefined) prefetchedImageUrls.delete(oldest);
  }
  prefetchedImageUrls.add(uri);
};

/**
 * Preloads HTTP/HTTPS image URLs into React Native's native image cache
 * using adaptive concurrency/limits based on the active network tier (2G/3G/4G/5G/Wi-Fi/Offline).
 */
export const prefetchImageUrls = (urls = [], limit = null) => {
  if (!Array.isArray(urls) || typeof Image?.prefetch !== 'function') return;
  const profile = getActiveNetworkProfile();
  if (!profile.allowBackgroundPrefetch && limit === null) return;
  const effectiveLimit = typeof limit === 'number' ? Math.min(limit, profile.prefetchLimit || limit) : (profile.prefetchLimit || 40);
  if (effectiveLimit <= 0) return;
  let queued = 0;
  for (const raw of urls) {
    if (queued >= effectiveLimit) break;
    const uri = getSafeImageUri(raw, '');
    if (
      uri &&
      (uri.startsWith('http://') || uri.startsWith('https://')) &&
      !prefetchedImageUrls.has(uri)
    ) {
      rememberPrefetchedUrl(uri);
      queued++;
      try {
        Image.prefetch(uri).catch(() => {});
      } catch (_) {}
    }
  }
};

// 1x1 transparent PNG data URI - completely valid for React Native Image and Web img, never triggers empty URI warning
export const TRANSPARENT_PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

export const isValidImageUri = (uri) => {
  if (!uri || typeof uri !== 'string') return false;
  const trimmed = uri.trim();
  return trimmed.length > 0 && trimmed !== 'null' && trimmed !== 'undefined' && (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('file://')
  );
};

// Canonical Supabase Storage beauty category fallbacks
export const DEFAULT_CATEGORY_FALLBACKS = {
  makeup: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/categories/icon_cat_7.png?v=2',
  skincare: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/categories/icon_cat_8.png?v=2',
  hairCare: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/categories/icon_cat_9.png?v=2',
  hairStylingTools: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/categories/icon_cat_hair_styling.png?v=2',
  bathBody: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/categories/icon_cat_11.png?v=2',
  fragrance: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/categories/icon_cat_fragrance.png?v=2',
  mensGrooming: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/categories/icon_cat_mens_grooming.png?v=2',
  nailCare: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/categories/icon_cat_14.png?v=2',
  salonProducts: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/categories/icon_cat_salon_professional.png?v=2',
  beautyTools: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/categories/icon_cat_beauty_accessories.png?v=2',
  personalCare: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/categories/icon_cat_personal_care.png?v=2',
  beautyKits: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/categories/icon_cat_18.png?v=2',
  default: 'https://mlhlpslhrvwjasbttghw.supabase.co/storage/v1/object/public/categories/icon_cat_7.png?v=2'
};

export const getSafeImageUri = (input, fallback = '') => {
  // If input is null/undefined
  if (!input) {
    return typeof fallback === 'string' ? fallback.trim() : '';
  }

  // If input is already an object (the exact cause of RCTImageView ReadableNativeMap crash)
  if (typeof input === 'object') {
    // Check if it's { uri: '...' }
    if (input.uri) {
      return getSafeImageUri(input.uri, fallback);
    }
    // Check if it's { data: { publicUrl: '...' } }
    if (input.data && typeof input.data === 'object' && input.data.publicUrl) {
      return getSafeImageUri(input.data.publicUrl, fallback);
    }
    // Check if it's { publicUrl: '...' }
    if (input.publicUrl) {
      return getSafeImageUri(input.publicUrl, fallback);
    }
    // Check if it's { url: '...' }
    if (input.url) {
      return getSafeImageUri(input.url, fallback);
    }
    // Check if it's { src: '...' }
    if (input.src) {
      return getSafeImageUri(input.src, fallback);
    }
    // Check if it's { path: '...' }
    if (input.path) {
      return getSafeImageUri(input.path, fallback);
    }
    // If it's an unrecognized object, fall back safely to valid string
    return typeof fallback === 'string' ? fallback.trim() : '';
  }

  // If input is a string
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined') {
      return typeof fallback === 'string' && fallback.trim() !== 'null' && fallback.trim() !== 'undefined' ? fallback.trim() : '';
    }

    // Check if it's a JSON string representing an object
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        return getSafeImageUri(parsed, fallback);
      } catch (_) {}
    }

    // Check if it's an HTTP/HTTPS URL or base64 data URL
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed.replace(/ /g, '%20');
    }
    if (trimmed.startsWith('data:image/')) {
      return trimmed;
    }

    // If it's a Supabase storage path (e.g., "products/xyz.jpg" or "categories/abc.png")
    if (trimmed.includes('/') && !trimmed.startsWith('file://')) {
      const parts = trimmed.split('/');
      const bucket = parts[0];
      const filePath = parts.slice(1).join('/');
      try {
        const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
        if (data?.publicUrl) return data.publicUrl;
      } catch (_) {}
    }

    return trimmed;
  }

  // Fallback default
  return typeof fallback === 'string' ? fallback.trim() : '';
};

/**
 * Returns a guaranteed valid React Native Image source object or local number.
 * Ensures RCTImageView never receives a nested map or invalid/empty src.
 */
export const getSafeImageSource = (imageInput, fallbackUri = '') => {
  if (typeof imageInput === 'number') {
    return imageInput;
  }
  const safeUri = getSafeImageUri(imageInput, fallbackUri);
  if (typeof safeUri === 'string' && safeUri.trim().length > 0) {
    const trimmed = safeUri.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return { uri: trimmed, cache: 'force-cache' };
    }
    return { uri: trimmed };
  }
  if (typeof fallbackUri === 'string' && fallbackUri.trim().length > 0) {
    const trimmedFallback = fallbackUri.trim();
    if (trimmedFallback.startsWith('http://') || trimmedFallback.startsWith('https://')) {
      return { uri: trimmedFallback, cache: 'force-cache' };
    }
    return { uri: trimmedFallback };
  }
  // Fallback to transparent pixel to prevent "source.uri should not be an empty string" warning in React Native
  return { uri: TRANSPARENT_PIXEL };
};

/**
 * Returns the most appropriate responsive image variant (thumbnail, small, medium, large, logo)
 * based on device display requirement, saving mobile bandwidth and accelerating loading.
 */
export const getResponsiveImageUri = (input, variant = 'medium', fallback = '') => {
  if (!input) return getSafeImageUri(fallback, '');

  if (typeof input === 'object') {
    const variants = input.variants || input.responsiveVariants;
    if (variants && typeof variants === 'object') {
      if (variant === 'thumbnail') {
        const u = variants.thumbnail || variants.small || variants.medium || variants.large;
        if (u) return getSafeImageUri(u, fallback);
      } else if (variant === 'small') {
        const u = variants.small || variants.medium || variants.thumbnail || variants.large;
        if (u) return getSafeImageUri(u, fallback);
      } else if (variant === 'medium') {
        const u = variants.medium || variants.large || variants.small;
        if (u) return getSafeImageUri(u, fallback);
      } else if (variant === 'large') {
        const u = variants.large || variants.medium;
        if (u) return getSafeImageUri(u, fallback);
      } else if (variant === 'logo') {
        const u = variants.logo || variants.small || variants.medium;
        if (u) return getSafeImageUri(u, fallback);
      }
    }
  }

  return getSafeImageUri(input, fallback);
};

/**
 * Optimizes image URLs for display dimensions and active network tier (2G/3G/4G/5G/Wi-Fi)
 * while preserving Supabase /object/public URLs intact.
 */
export const getOptimizedImageUri = (input, { variant, width, fallback = '', isBanner = false } = {}) => {
  const profile = getActiveNetworkProfile();
  const targetVariant = variant || (isBanner ? profile.bannerVariant : profile.imageVariant) || 'small';
  const targetWidth = width || (isBanner ? profile.bannerWidth : profile.imageWidth) || 400;
  const uri = getResponsiveImageUri(input, targetVariant, fallback);
  if (!uri || typeof uri !== 'string') return '';
  if (uri.includes('res.cloudinary.com') && uri.includes('/upload/') && !uri.includes('/upload/w_')) {
    return uri.replace('/upload/', `/upload/w_${targetWidth},q_auto,f_auto/`);
  }
  if (uri.includes('images.unsplash.com') && !uri.includes('w=')) {
    const sep = uri.includes('?') ? '&' : '?';
    return `${uri}${sep}w=${targetWidth}&q=75&auto=format`;
  }
  return uri;
};

export default {
  TRANSPARENT_PIXEL,
  isValidImageUri,
  getSafeImageUri,
  getSafeImageSource,
  getResponsiveImageUri,
  getOptimizedImageUri,
  DEFAULT_CATEGORY_FALLBACKS
};
