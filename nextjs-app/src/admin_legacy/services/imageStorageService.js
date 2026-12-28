/**
 * SALBEAU MAKEUPSTORE — ENTERPRISE IMAGE STORAGE SERVICE
 * 
 * Orchestrates:
 * 1. Pre-upload automatic compression using specialized profiles
 * 2. Responsive variant generation (thumbnail, small, medium, large)
 * 3. Upload to persistent PostgreSQL Storage buckets (brand-logos, products, categories)
 * 4. High-availability fallback caching for offline or network-degraded environments
 * 5. Returns canonical URLs, paths, dimensions, and storage savings analytics
 */

import { 
  optimizeImage, 
  generateResponsiveVariants, 
  fetchImageUrlAsBlob, 
  formatBytes 
} from '../utils/imageOptimizer.js';

/**
 * Uploads an image buffer/file to the Next.js AWS S3 backend (/api/storage/upload).
 */
async function uploadToS3Api(fileOrBlob, { profileType, folder, filenamePrefix, oldUrl }) {
  const formData = new FormData();
  formData.append('file', fileOrBlob, fileOrBlob.name || `${filenamePrefix || 'asset'}.webp`);
  formData.append('profileType', profileType || 'PRODUCT');
  if (folder) formData.append('folder', folder);
  if (filenamePrefix) formData.append('filenamePrefix', filenamePrefix);
  if (oldUrl) formData.append('oldUrl', oldUrl);

  const res = await fetch('/api/storage/upload', {
    method: 'POST',
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok || !data?.url) {
    throw new Error(data?.error || `S3 upload failed (HTTP ${res.status})`);
  }
  return data;
}

/**
 * Deletes an image from AWS S3 by key or direct S3 URL.
 */
export async function deleteImageFromStorage(urlOrKey) {
  if (!urlOrKey || typeof urlOrKey !== 'string') return { ok: false };
  try {
    const res = await fetch('/api/storage/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: urlOrKey, key: urlOrKey }),
    });
    return await res.json().catch(() => ({ ok: res.ok }));
  } catch (err) {
    console.warn('S3 delete request failed:', err);
    return { ok: false, error: err?.message || 'Delete failed' };
  }
}

/**
 * Uploads an image to AWS S3 (salbeau-prod-public-media) with automatic profile-based optimization.
 * 
 * @param {File|Blob|string} source - Input image (file, blob, data URL, or external URL)
 * @param {string} profileType - 'BRAND_LOGO' | 'CATEGORY' | 'SUBCATEGORY' | 'PRODUCT' | 'HOME_BANNER' | 'PROMOTIONAL_BANNER' | 'STORE_LOGO'
 * @param {object} options - { folder, filenamePrefix, generateVariants, brandCode, oldUrl }
 */
export async function uploadOptimizedImage(source, profileType = 'PRODUCT', options = {}) {
  const {
    folder = 'assets',
    filenamePrefix = 'img',
    generateVariants = false,
    brandCode = null,
    oldUrl = null,
  } = options;

  if (!source) return null;

  // If already an existing persistent Storage URL (S3 or Supabase), return as-is
  if (typeof source === 'string' && source.startsWith('http') && !source.includes('localhost') && !source.startsWith('data:')) {
    const isAlreadyHostedS3 = source.includes('.amazonaws.com/') && source.includes('salbeau-');
    const isRemoteAsset = source.includes('/storage/v1/object/public/') || isAlreadyHostedS3;
    const shouldCompressRemote = options.downloadRemote !== false && !isRemoteAsset;
    if (shouldCompressRemote) {
      const blob = await fetchImageUrlAsBlob(source);
      if (blob) {
        source = blob;
      } else {
        return {
          url: source,
          masterUrl: source,
          variants: {},
          stats: { savingsPercent: 0, originalSize: 0, optimizedSize: 0 }
        };
      }
    } else {
      return {
        url: source,
        masterUrl: source,
        variants: {},
        stats: { savingsPercent: 0, originalSize: 0, optimizedSize: 0 }
      };
    }
  }

  // 1. Optimize master image with profile
  const optimized = await optimizeImage(source, profileType, {
    filename: `${filenamePrefix}_master.webp`
  });

  const timestamp = Date.now();
  const cleanPrefix = (brandCode || filenamePrefix || 'asset').toLowerCase().replace(/[^a-z0-9_-]/g, '');

  let publicUrl = null;
  let storagePath = '';
  let uploadSuccess = false;

  // 2. Upload master image to AWS S3 via /api/storage/upload
  try {
    const s3Res = await uploadToS3Api(optimized.file, {
      profileType,
      folder,
      filenamePrefix: cleanPrefix,
      oldUrl,
    });
    publicUrl = s3Res.url;
    storagePath = s3Res.key;
    uploadSuccess = true;
  } catch (err) {
    console.warn('AWS S3 upload failed, falling back to optimized dataUrl:', err?.message || err);
  }

  // Fallback: If S3 unreachable, use optimized high-efficiency data URL
  if (!uploadSuccess || !publicUrl) {
    publicUrl = optimized.dataUrl;
  }

  // 3. Generate responsive variants in parallel if required (e.g. for products)
  const variants = {};
  if (generateVariants && profileType === 'PRODUCT') {
    try {
      const variantResults = await generateResponsiveVariants(optimized.blob, cleanPrefix);
      const variantPromises = Object.entries(variantResults).map(async ([key, v]) => {
        let variantUrl = v.dataUrl;
        if (uploadSuccess) {
          try {
            const vRes = await uploadToS3Api(v.file, {
              profileType,
              folder,
              filenamePrefix: `${cleanPrefix}_${key}`,
            });
            if (vRes?.url) {
              variantUrl = vRes.url;
            }
          } catch {
            // fallback to dataUrl
          }
        }
        return { key, variantUrl };
      });

      const settled = await Promise.allSettled(variantPromises);
      settled.forEach(res => {
        if (res.status === 'fulfilled' && res.value) {
          variants[res.value.key] = res.value.variantUrl;
        }
      });
    } catch (varErr) {
      console.warn('Failed to generate responsive variants:', varErr);
    }
  }

  return {
    url: publicUrl,
    masterUrl: publicUrl,
    storagePath,
    width: optimized.width,
    height: optimized.height,
    originalSize: optimized.originalSize,
    optimizedSize: optimized.optimizedSize,
    savedPercent: optimized.savedPercent,
    durationMs: optimized.durationMs,
    format: 'webp',
    hasTransparency: optimized.hasTransparency,
    variants,
    stats: {
      originalSize: optimized.originalSize,
      optimizedSize: optimized.optimizedSize,
      savingsPercent: optimized.savedPercent,
      originalFormatted: formatBytes(optimized.originalSize),
      optimizedFormatted: formatBytes(optimized.optimizedSize),
      durationMs: optimized.durationMs
    }
  };
}
