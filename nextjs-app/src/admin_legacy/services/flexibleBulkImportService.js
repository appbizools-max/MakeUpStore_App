/**
 * Flexible Bulk Product Import, Auto-SKU, Async Image Fetch & 10,000-Product Batch Engine
 */
import { generateProductSku, generateVariantInternalSku } from './skuService.js';
import { searchBeautyImages } from './imageSearchService.js';
import { getMissingFieldsForRow, computeDraftRowStatus } from './bulkDraftPersistenceService.js';
import { supabase, supabaseAdmin } from '../config/supabase.js';
import { parseSizeWeight } from '../utils/sizeWeightUtils.js';

const HEADER_ALIASES = {
  name: ['product name', 'product_name', 'name', 'title', 'item name'],
  productType: ['product type', 'product_type', 'type', 'variant type', 'variant_type'],
  category: ['category', 'main category', 'main_category'],
  subcategory: ['subcategory', 'sub category', 'sub_category'],
  brand: ['brand', 'brand name', 'brand_name'],
  description: ['description', 'desc', 'product description'],
  mrp: ['mrp', 'max retail price', 'list price'],
  generalPrice: ['selling price', 'selling_price', 'general_user_price', 'general price', 'retail price', 'price'],
  generalDiscount: ['general_discount_%', 'general discount %', 'general_discount', 'general discount', 'general_percentage', 'general percentage', 'general_%'],
  salonPrice: ['salon_price', 'salon price', 'wholesale price'],
  salonDiscount: ['salon_discount_%', 'salon discount %', 'salon_discount', 'salon discount', 'salon_percentage', 'salon percentage', 'salon_%'],
  artistPrice: ['makeup_artist_price', 'makeup artist price', 'artist price', 'artist_price'],
  artistDiscount: ['makeup_artist_discount_%', 'makeup artist discount %', 'artist_discount', 'artist discount', 'makeup_artist_discount', 'makeup artist discount', 'artist_percentage', 'artist_%'],
  beauticianPrice: ['beautician_price', 'beautician price', 'vip price'],
  beauticianDiscount: ['beautician_discount_%', 'beautician discount %', 'beautician_discount', 'beautician discount', 'beautician_percentage', 'beautician percentage', 'beautician_%'],
  costPrice: ['cost price', 'cost_price', 'purchase price'],
  stockQty: ['stock quantity', 'stock_quantity', 'stock', 'qty', 'quantity'],
  minStock: ['minimum stock', 'minimum_stock', 'min stock'],
  unit: ['unit', 'uom', 'volume_unit', 'volume unit', 'size_unit', 'size unit', 'weight_unit', 'weight unit'],
  attributes: ['product attributes', 'product_attributes', 'attributes'],
  shadeName: ['variant information', 'variant_information', 'variant', 'shade name', 'shade_name', 'shade', 'color', 'colour'],
  hexCode: ['hex & swatch', 'hex_swatch', 'hex', 'hex code', 'hex_code', 'hex color', 'hex_color', 'hex color code', 'hex_color_code', 'color hex', 'color code', 'color_code', 'swatch'],
  size: ['size_or_weight', 'size or weight', 'size', 'volume', 'product volume', 'product_volume', 'net volume', 'net_volume', 'weight', 'net_qty', 'net qty', 'net_quantity', 'net quantity', 'pack_size', 'pack size', 'capacity', 'quantity/volume', 'quantity'],
  gst: ['gst_%', 'gst %', 'gst_percent', 'gst', 'gst slab', 'gst_slab', 'gst_rate', 'gst rate'],
  gstAmount: ['gst_amount', 'gst amount', 'gst amt', 'tax_amount', 'tax amount'],
  finalMrp: ['final_mrp', 'final mrp', 'mrp_incl_gst', 'mrp incl gst', 'mrp_including_gst', 'mrp including gst'],
  tags: ['tags', 'keywords', 'search keywords'],
  productActive: ['product_active', 'product active', 'active', 'enabled'],
  status: ['status', 'product status'],
  sku: ['sku', 'sku_number', 'sku number', 'parent_sku', 'variant_sku'],
  barcode: ['barcode', 'ean', 'upc'],
  image: ['image', 'image url', 'image_url', 'photo']
};

function resolveMappedValue(rawObj, canonicalField) {
  const aliases = HEADER_ALIASES[canonicalField] || [canonicalField];
  for (const [k, v] of Object.entries(rawObj || {})) {
    const normKey = String(k).trim().toLowerCase().replace(/[_-]+/g, ' ');
    if (aliases.includes(normKey) || aliases.includes(String(k).trim().toLowerCase())) {
      return v;
    }
  }
  return '';
}

function sanitizeCell(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return val;
  const s = String(val).trim();
  // CWE-1236 neutralization
  if (/^[=+\-@\t\r]/.test(s)) return `'${s}`;
  return s;
}

function resolveRolePriceAndDiscount(mrpNum, rawPriceVal, rawDiscountVal) {
  const mrp = Number(mrpNum) || 0;
  const rawPriceStr = rawPriceVal !== undefined && rawPriceVal !== null ? String(rawPriceVal).trim() : '';
  const rawDiscStr = rawDiscountVal !== undefined && rawDiscountVal !== null ? String(rawDiscountVal).trim() : '';

  // Case 1: Percentage entered inside the price cell (e.g. "15%" or "30 %")
  if (rawPriceStr.endsWith('%')) {
    const pct = Math.max(0, Math.min(100, Number(rawPriceStr.replace('%', '').trim()) || 0));
    const price = mrp > 0 ? Math.round((mrp * (1 - pct / 100)) * 100) / 100 : '';
    return { price, discount: pct };
  }

  // Case 2: Explicit numeric price/cost entered
  const numPrice = rawPriceStr !== '' ? Number(rawPriceStr) : NaN;
  if (!Number.isNaN(numPrice) && numPrice > 0) {
    const pct = mrp > 0 && numPrice <= mrp
      ? Math.round(((mrp - numPrice) / mrp) * 10000) / 100
      : 0;
    return { price: numPrice, discount: pct };
  }

  // Case 3: Explicit discount percentage column entered
  if (rawDiscStr !== '') {
    const pct = Math.max(0, Math.min(100, Number(rawDiscStr.replace('%', '').trim()) || 0));
    const price = mrp > 0 ? Math.round((mrp * (1 - pct / 100)) * 100) / 100 : '';
    return { price, discount: pct };
  }

  return { price: '', discount: '' };
}

/**
 * Parses arbitrary Excel/paste rows flexibly without requiring SKU, Image, or every field.
 * Automatically generates collision-safe SKUs and flags missing fields for Draft completion.
 */
export function parseFlexibleExcelRows(rawObjects = [], existingCatalogSkus = [], options = {}) {
  const usedSkus = new Set(
    (existingCatalogSkus || []).filter(Boolean).map(s => String(s).trim().toUpperCase())
  );
  const prefixCounters = new Map();
  const applyRuleDiscounts = options?.applyToBulkUpload !== false;
  const defaultRoleDiscounts = {
    general: applyRuleDiscounts ? (Number(options?.roleDiscounts?.general ?? 0) || 0) : 0,
    salon: applyRuleDiscounts ? (Number(options?.roleDiscounts?.salon ?? 0) || 0) : 0,
    artist: applyRuleDiscounts ? (Number(options?.roleDiscounts?.artist ?? 0) || 0) : 0,
    beautician: applyRuleDiscounts ? (Number(options?.roleDiscounts?.beautician ?? 0) || 0) : 0,
  };

  const parsedRows = [];

  (rawObjects || []).forEach((raw, idx) => {
    const name = String(sanitizeCell(resolveMappedValue(raw, 'name'))).trim();
    const category = String(sanitizeCell(resolveMappedValue(raw, 'category'))).trim();
    const subcategory = String(sanitizeCell(resolveMappedValue(raw, 'subcategory'))).trim();
    const brand = String(sanitizeCell(resolveMappedValue(raw, 'brand'))).trim();
    const productType = String(sanitizeCell(resolveMappedValue(raw, 'productType'))).trim();
    const description = String(sanitizeCell(resolveMappedValue(raw, 'description'))).trim();

    const mrpNum = Number(resolveMappedValue(raw, 'mrp')) || 0;
    const genResolved = resolveRolePriceAndDiscount(
      mrpNum,
      resolveMappedValue(raw, 'generalPrice'),
      resolveMappedValue(raw, 'generalDiscount')
    );
    const finalMrp = mrpNum > 0 ? mrpNum : (Number(genResolved.price) || 0);
    const defaultGenDisc = defaultRoleDiscounts.general;
    const finalSell = genResolved.price !== ''
      ? genResolved.price
      : (finalMrp > 0 ? Math.round(finalMrp * (1 - defaultGenDisc / 100)) : '');
    const generalDiscount = genResolved.discount !== ''
      ? genResolved.discount
      : (finalMrp > 0 && finalSell !== '' ? Math.round(((finalMrp - Number(finalSell)) / finalMrp) * 10000) / 100 : (defaultGenDisc > 0 ? defaultGenDisc : ''));

    const salonResolved = resolveRolePriceAndDiscount(
      finalMrp,
      resolveMappedValue(raw, 'salonPrice'),
      resolveMappedValue(raw, 'salonDiscount')
    );
    const artistResolved = resolveRolePriceAndDiscount(
      finalMrp,
      resolveMappedValue(raw, 'artistPrice'),
      resolveMappedValue(raw, 'artistDiscount')
    );
    const beauticianResolved = resolveRolePriceAndDiscount(
      finalMrp,
      resolveMappedValue(raw, 'beauticianPrice'),
      resolveMappedValue(raw, 'beauticianDiscount')
    );

    const effectiveSalonDisc = salonResolved.discount !== '' ? salonResolved.discount : defaultRoleDiscounts.salon;
    const effectiveArtistDisc = artistResolved.discount !== '' ? artistResolved.discount : defaultRoleDiscounts.artist;
    const effectiveBeauticianDisc = beauticianResolved.discount !== '' ? beauticianResolved.discount : defaultRoleDiscounts.beautician;

    const salonPrice = salonResolved.price !== '' ? salonResolved.price : (finalMrp > 0 ? Math.round(finalMrp * (1 - effectiveSalonDisc / 100)) : 0);
    const artistPrice = artistResolved.price !== '' ? artistResolved.price : (finalMrp > 0 ? Math.round(finalMrp * (1 - effectiveArtistDisc / 100)) : 0);
    const beauticianPrice = beauticianResolved.price !== '' ? beauticianResolved.price : (finalMrp > 0 ? Math.round(finalMrp * (1 - effectiveBeauticianDisc / 100)) : 0);

    let sku = String(sanitizeCell(resolveMappedValue(raw, 'sku'))).trim().toUpperCase();
    if (!sku || usedSkus.has(sku)) {
      sku = generateProductSku({
        brand: brand || 'SAL',
        category: category || 'GEN',
        name: name || `ITEM${idx + 1}`,
        existingSkus: usedSkus,
        prefixCounters
      });
    }
    usedSkus.add(sku);

    const image = String(resolveMappedValue(raw, 'image') || '').trim();
    const shadeName = String(sanitizeCell(resolveMappedValue(raw, 'shadeName'))).trim();
    const hexCode = String(resolveMappedValue(raw, 'hexCode') || '').trim();
    const rawUnitStr = String(sanitizeCell(resolveMappedValue(raw, 'unit'))).trim();
    let rawSizeStr = String(sanitizeCell(resolveMappedValue(raw, 'size'))).trim();
    if (!rawSizeStr) {
      const qtyFallback = String(sanitizeCell(resolveMappedValue(raw, 'stockQty'))).trim();
      if (qtyFallback && /[a-zA-Z]/.test(qtyFallback)) {
        rawSizeStr = qtyFallback;
      }
    }
    if (rawSizeStr && /^\d+(?:\.\d+)?$/.test(rawSizeStr) && rawUnitStr) {
      rawSizeStr = `${rawSizeStr} ${rawUnitStr}`;
    }
    if (!rawSizeStr && name) {
      const nameSizeMatch = name.match(/\b(\d+(?:\.\d+)?\s*(?:mg|g|gm|gms|kg|ml|l|mm|cm|m|pcs|piece|pieces|pack|set|pair))\b/i);
      if (nameSizeMatch) {
        rawSizeStr = nameSizeMatch[1];
      }
    }
    const parsedSize = parseSizeWeight(rawSizeStr);
    const size = parsedSize.size;
    const rawGstVal = resolveMappedValue(raw, 'gst');
    const parsedGst = (rawGstVal !== '' && rawGstVal !== null && rawGstVal !== undefined && !isNaN(Number(rawGstVal)))
      ? Math.max(0, Math.min(28, Number(rawGstVal)))
      : '';
    const rawGstAmountVal = sanitizeCell(resolveMappedValue(raw, 'gstAmount'));
    const rawFinalMrpVal = sanitizeCell(resolveMappedValue(raw, 'finalMrp'));
    // MRP is already GST-inclusive (Final Cost): extract tax breakdown from MRP, never add GST on top
    const inclusiveMrpNum = finalMrp !== '' && !isNaN(Number(finalMrp))
      ? Number(finalMrp)
      : (rawFinalMrpVal !== '' && !isNaN(Number(rawFinalMrpVal)) ? Number(rawFinalMrpVal) : 0);
    const computedGstAmount = rawGstAmountVal !== '' && !isNaN(Number(rawGstAmountVal))
      ? Number(Number(rawGstAmountVal).toFixed(2))
      : (inclusiveMrpNum > 0 && parsedGst !== ''
          ? Number((inclusiveMrpNum - (inclusiveMrpNum / (1 + Number(parsedGst) / 100))).toFixed(2))
          : '');
    const computedFinalMrp = rawFinalMrpVal !== '' && !isNaN(Number(rawFinalMrpVal))
      ? Number(Number(rawFinalMrpVal).toFixed(2))
      : (inclusiveMrpNum > 0 ? inclusiveMrpNum : '');
    const barcode = String(sanitizeCell(resolveMappedValue(raw, 'barcode'))).trim();
    const rawStatus = String(resolveMappedValue(raw, 'status') || '').trim().toLowerCase();
    const rawActive = String(resolveMappedValue(raw, 'productActive') || '').trim().toLowerCase();
    const isProductActive = rawActive
      ? !['false', '0', 'no', 'inactive'].includes(rawActive)
      : (rawStatus !== 'inactive' && rawStatus !== 'draft');

    const row = {
      _id: `row_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      productType,
      category,
      subcategory,
      brand,
      brandName: brand,
      description,
      mrp: finalMrp || '',
      generalPrice: finalSell || '',
      generalDiscount: generalDiscount !== '' ? generalDiscount : '',
      salonPrice: salonPrice || '',
      salonDiscount: salonResolved.discount !== '' ? salonResolved.discount : (effectiveSalonDisc > 0 ? effectiveSalonDisc : ''),
      artistPrice: artistPrice || '',
      artistDiscount: artistResolved.discount !== '' ? artistResolved.discount : (effectiveArtistDisc > 0 ? effectiveArtistDisc : ''),
      beauticianPrice: beauticianPrice || '',
      beauticianDiscount: beauticianResolved.discount !== '' ? beauticianResolved.discount : (effectiveBeauticianDisc > 0 ? effectiveBeauticianDisc : ''),
      costPrice: Number(resolveMappedValue(raw, 'costPrice')) || '',
      stockQty: resolveMappedValue(raw, 'stockQty') ?? '',
      minStock: resolveMappedValue(raw, 'minStock') ?? '',
      unit: String(sanitizeCell(resolveMappedValue(raw, 'unit'))).trim(),
      attributes: String(sanitizeCell(resolveMappedValue(raw, 'attributes'))).trim(),
      shade: shadeName,
      shadeName,
      hexColor: hexCode || '',
      hexCode: hexCode || '',
      size,
      netQty: size || '',
      size_value: parsedSize.size_value,
      size_unit: parsedSize.size_unit,
      custom_size_unit: parsedSize.custom_size_unit,
      gst: parsedGst,
      gstPercent: parsedGst,
      gstAmount: computedGstAmount,
      finalMrp: computedFinalMrp,
      tags: String(sanitizeCell(resolveMappedValue(raw, 'tags'))).trim(),
      sku,
      parentSku: sku,
      variantSku: shadeName ? generateVariantInternalSku(sku, 1, shadeName) : sku,
      barcode,
      image,
      imageUrl: image,
      images: image ? [image] : [],
      imageStatus: image ? 'ready' : 'pending',
      productActive: isProductActive,
      enabled: isProductActive,
      status: rawStatus || 'draft',
      channelVisibility: (() => {
        const cv = String(sanitizeCell(raw.channelVisibility || raw.channel_visibility || raw.CHANNEL_VISIBILITY || 'both')).toLowerCase().trim();
        return ['b2b', 'b2c', 'both'].includes(cv) ? cv : 'both';
      })(),
      b2bEnabled: String(raw.b2bEnabled ?? raw.b2b_enabled ?? 'true').toLowerCase() !== 'false',
      b2cEnabled: String(raw.b2cEnabled ?? raw.b2c_enabled ?? 'true').toLowerCase() !== 'false',
      isTrending: ['true', 'yes', '1'].includes(String(raw.isTrending ?? raw.is_trending ?? '').toLowerCase().trim()),
      isFeatured: ['true', 'yes', '1'].includes(String(raw.isFeatured ?? raw.is_featured ?? '').toLowerCase().trim()),
      isBestSeller: ['true', 'yes', '1'].includes(String(raw.isBestSeller ?? raw.is_bestseller ?? '').toLowerCase().trim()),
      isTopRecommendation: ['true', 'yes', '1'].includes(String(raw.isTopRecommendation ?? raw.is_top_recommendation ?? '').toLowerCase().trim())
    };

    row.draftStatus = computeDraftRowStatus(row);
    row.missingFields = getMissingFieldsForRow(row);
    parsedRows.push(row);
  });

  return parsedRows;
}

/**
 * Two-stage validation: Stage 2 (Publish) validates only genuinely required fields
 * per product, so valid products import cleanly while incomplete rows stay in draft.
 */
export function splitRowsForPublish(rows = []) {
  const validRows = [];
  const incompleteRows = [];

  (rows || []).forEach(r => {
    const hasName = Boolean(String(r.name || '').trim());
    const hasCategory = Boolean(String(r.category || '').trim());
    const price = Number(r.generalPrice || r.mrp || 0);
    if (hasName && hasCategory && price > 0) {
      validRows.push(r);
    } else {
      incompleteRows.push({
        ...r,
        draftStatus: 'incomplete',
        missingFields: getMissingFieldsForRow(r)
      });
    }
  });

  return { validRows, incompleteRows };
}

/**
 * Asynchronously fetches missing product images without blocking import or UI.
 */
export async function fetchMissingImagesForRows(rows = [], onImageFetched, concurrency = 3) {
  const targets = (rows || []).filter(r => !r.image && !r.imageUrl && r.name);
  if (targets.length === 0) return { fetched: 0, pending: 0 };

  let idx = 0;
  let fetched = 0;
  let pending = 0;

  const worker = async () => {
    while (idx < targets.length) {
      const row = targets[idx++];
      try {
        const query = [row.brand, row.name, row.shadeName, row.category].filter(Boolean).join(' ');
        const results = await searchBeautyImages(query);
        if (Array.isArray(results) && results.length > 0 && results[0].url) {
          fetched++;
          if (onImageFetched) onImageFetched(row._id, results[0].url, 'fetched');
        } else {
          pending++;
          if (onImageFetched) onImageFetched(row._id, '', 'pending');
        }
      } catch (_) {
        pending++;
        if (onImageFetched) onImageFetched(row._id, '', 'pending');
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, () => worker()));
  return { fetched, pending };
}

/**
 * Executes a batched import (optimized for up to 10,000 products) with recoverable progress tracking.
 */
export async function executeBatchedBulkImport({
  rows = [],
  draftId = null,
  saveBatchFn,
  batchSize = 250,
  onProgress
}) {
  const total = rows.length;
  const jobId = `job_${Date.now()}`;
  let completed = 0;
  let failed = 0;
  let checkpointDisabled = false;
  const errors = [];

  const emitProgress = (processingCount, status = 'running') => {
    const pending = Math.max(0, total - completed - failed - processingCount);
    const percent = total > 0 ? Math.min(100, Math.round(((completed + failed) / total) * 100)) : 100;
    if (onProgress) {
      onProgress({ jobId, total, processing: processingCount, completed, failed, pending, percent, status });
    }
  };

  emitProgress(0, 'running');

  for (let i = 0; i < total; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    emitProgress(batch.length, 'running');

    try {
      const res = await saveBatchFn(batch);
      if (res && typeof res.inserted === 'number') {
        const okCount = (res.inserted || 0) + (res.updated || 0);
        const failCount = Math.max(0, batch.length - okCount);
        completed += okCount;
        failed += failCount;
      } else {
        completed += batch.length;
      }
    } catch (err) {
      failed += batch.length;
      errors.push({ batchStart: i, message: err?.message || 'Batch save error' });
    }

    emitProgress(0, 'running');

    // Persist job checkpoint non-blocking (skip if offline or previous checkpoint failed)
    if (!checkpointDisabled && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      Promise.resolve().then(async () => {
        try {
          const client = supabaseAdmin || supabase;
          const { error: cpErr } = await client.from('bulk_import_jobs').upsert({
            id: jobId,
            draft_id: draftId,
            total_products: total,
            processing_count: 0,
            completed_count: completed,
            failed_count: failed,
            pending_count: Math.max(0, total - completed - failed),
            status: completed + failed >= total ? (failed > 0 ? 'partial_failure' : 'completed') : 'running',
            error_summary: errors,
            updated_at: new Date().toISOString()
          }, { onConflict: 'id' });
          if (cpErr) checkpointDisabled = true;
        } catch (_) {
          checkpointDisabled = true;
        }
      });
    }
  }

  const finalStatus = failed > 0 ? (completed > 0 ? 'partial_failure' : 'failed') : 'completed';
  emitProgress(0, finalStatus);
  return { jobId, total, completed, failed, errors, status: finalStatus };
}
