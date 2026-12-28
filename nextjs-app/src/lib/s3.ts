import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  HeadObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import crypto from 'crypto';

const DEFAULT_REGION = 'ap-south-1';
const DEFAULT_BUCKET = 'salbeau-prod-public-media';
const DEFAULT_PRIVATE_BUCKET = 'salbeau-prod-private-docs';
const DEFAULT_OPS_BUCKET = 'salbeau-prod-ops-data';
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_EXCEL_BYTES = 25 * 1024 * 1024; // 25 MB
const EXCEL_IMPORTS_PREFIX = 'excel-imports/';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/svg+xml',
]);

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

const KNOWN_S3_PREFIXES = [
  'products/',
  'brands/',
  'categories/',
  'banners/',
  'store/',
  'misc/',
];

let cachedClient: S3Client | null = null;
let cachedPrivateClient: S3Client | null = null;
let cachedOpsClient: S3Client | null = null;

export function getS3Config() {
  const region = (process.env.AWS_REGION || DEFAULT_REGION).trim();
  const bucket = (process.env.AWS_S3_PUBLIC_BUCKET || DEFAULT_BUCKET).trim();
  const accessKeyId = (process.env.AWS_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.AWS_SECRET_ACCESS_KEY || '').trim();

  return { region, bucket, accessKeyId, secretAccessKey };
}

export function getPrivateS3Config() {
  const region = (process.env.AWS_REGION || DEFAULT_REGION).trim();
  const bucket = (process.env.AWS_S3_PRIVATE_BUCKET || DEFAULT_PRIVATE_BUCKET).trim();
  const accessKeyId = (process.env.AWS_PRIVATE_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.AWS_PRIVATE_SECRET_ACCESS_KEY || '').trim();

  return { region, bucket, accessKeyId, secretAccessKey };
}

export function getOpsS3Config() {
  const region = (process.env.AWS_REGION || DEFAULT_REGION).trim();
  const bucket = (process.env.AWS_S3_OPS_BUCKET || DEFAULT_OPS_BUCKET).trim();
  const accessKeyId = (process.env.AWS_OPS_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.AWS_OPS_SECRET_ACCESS_KEY || '').trim();

  return { region, bucket, accessKeyId, secretAccessKey };
}

export function getS3Client(): S3Client {
  const { region, accessKeyId, secretAccessKey } = getS3Config();
  if (!accessKeyId || !secretAccessKey) {
    throw new Error('AWS S3 credentials (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY) are not configured.');
  }
  if (!cachedClient) {
    cachedClient = new S3Client({
      region,
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  return cachedClient;
}

export function getPrivateS3Client(): S3Client {
  const { region, accessKeyId, secretAccessKey } = getPrivateS3Config();
  if (!accessKeyId || !secretAccessKey) {
    throw new Error('AWS S3 private credentials (AWS_PRIVATE_ACCESS_KEY_ID / AWS_PRIVATE_SECRET_ACCESS_KEY) are not configured.');
  }
  if (!cachedPrivateClient) {
    cachedPrivateClient = new S3Client({
      region,
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  return cachedPrivateClient;
}

export function getOpsS3Client(): S3Client {
  const { region, accessKeyId, secretAccessKey } = getOpsS3Config();
  if (!accessKeyId || !secretAccessKey) {
    throw new Error('AWS S3 ops credentials (AWS_OPS_ACCESS_KEY_ID / AWS_OPS_SECRET_ACCESS_KEY) are not configured.');
  }
  if (!cachedOpsClient) {
    cachedOpsClient = new S3Client({
      region,
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  return cachedOpsClient;
}

/**
 * Maps a profileType + folder hint to a canonical S3 folder prefix inside salbeau-prod-public-media.
 */
export function resolveS3Folder(profileType?: string | null, folderHint?: string | null): string {
  const profile = String(profileType || '').trim().toUpperCase();
  const hint = String(folderHint || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '');

  if (hint === 'products/main' || hint === 'product-main') return 'products/main';
  if (hint === 'products/gallery' || hint === 'gallery') return 'products/gallery';
  if (hint === 'products/variants' || hint === 'variants' || hint === 'shades') return 'products/variants';
  if (hint === 'brands' || hint === 'brand-logos') return 'brands';
  if (hint === 'categories/main' || hint === 'categories') return 'categories/main';
  if (hint === 'categories/sub' || hint === 'subcategories') return 'categories/sub';
  if (hint === 'banners/hero') return 'banners/hero';
  if (hint === 'banners/promo' || hint === 'banners/promotional') return 'banners/promo';
  if (hint === 'banners') return profile === 'PROMOTIONAL_BANNER' ? 'banners/promo' : 'banners/hero';
  if (hint === 'store/logo' || hint === 'store' || hint === 'store-logo') return 'store/logo';

  switch (profile) {
    case 'BRAND_LOGO':
      return 'brands';
    case 'CATEGORY':
      return 'categories/main';
    case 'SUBCATEGORY':
      return 'categories/sub';
    case 'HOME_BANNER':
      return 'banners/hero';
    case 'PROMOTIONAL_BANNER':
      return 'banners/promo';
    case 'STORE_LOGO':
      return 'store/logo';
    case 'PRODUCT':
      return 'products/main';
    default:
      return hint && KNOWN_S3_PREFIXES.some((p) => `${hint}/`.startsWith(p)) ? hint : 'misc';
  }
}

export function validateImageBuffer(
  buffer: Buffer,
  mimeType: string
): { valid: boolean; error?: string; normalizedMime: string; ext: string } {
  const normalizedMime = String(mimeType || '').toLowerCase().split(';')[0].trim();

  if (!ALLOWED_IMAGE_MIME_TYPES.has(normalizedMime)) {
    return {
      valid: false,
      error: `Unsupported image format (${normalizedMime || 'unknown'}). Allowed: JPG, PNG, WebP, AVIF, GIF, SVG.`,
      normalizedMime,
      ext: 'bin',
    };
  }

  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'Image file is empty.', normalizedMime, ext: 'bin' };
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      error: `Image file exceeds maximum allowed size of ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB.`,
      normalizedMime,
      ext: 'bin',
    };
  }

  // Magic-byte verification for common raster formats
  if (normalizedMime === 'image/png') {
    const isPng = buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    if (!isPng) return { valid: false, error: 'Invalid PNG file signature.', normalizedMime, ext: 'png' };
  } else if (normalizedMime === 'image/jpeg' || normalizedMime === 'image/jpg') {
    const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (!isJpeg) return { valid: false, error: 'Invalid JPEG file signature.', normalizedMime, ext: 'jpg' };
  } else if (normalizedMime === 'image/webp') {
    const isWebp =
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!isWebp) return { valid: false, error: 'Invalid WebP file signature.', normalizedMime, ext: 'webp' };
  } else if (normalizedMime === 'image/gif') {
    const head = buffer.subarray(0, 6).toString('ascii');
    if (head !== 'GIF87a' && head !== 'GIF89a') {
      return { valid: false, error: 'Invalid GIF file signature.', normalizedMime, ext: 'gif' };
    }
  } else if (normalizedMime === 'image/svg+xml') {
    const text = buffer.subarray(0, 512).toString('utf8').toLowerCase();
    if (!text.includes('<svg') || text.includes('<script')) {
      return { valid: false, error: 'Invalid or unsafe SVG file.', normalizedMime, ext: 'svg' };
    }
  }

  return {
    valid: true,
    normalizedMime,
    ext: MIME_TO_EXT[normalizedMime] || 'webp',
  };
}

export function buildDirectS3Url(key: string): string {
  const { bucket, region } = getS3Config();
  const cleanKey = String(key || '').replace(/^\/+/, '');
  const encodedKey = cleanKey
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `https://${bucket}.s3.${region}.amazonaws.com/${encodedKey}`;
}

export function isKnownS3Key(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:') || trimmed.startsWith('/')) {
    return false;
  }
  return KNOWN_S3_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
}

export function extractS3Key(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (isKnownS3Key(trimmed)) {
    return trimmed.split('?')[0];
  }

  const rawUrl: string = trimmed;
  if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
    return null;
  }

  try {
    const parsed = new URL(rawUrl);
    const { bucket } = getS3Config();
    const host = parsed.hostname.toLowerCase();

    // Virtual-hosted style: <bucket>.s3.<region>.amazonaws.com/<key> or <bucket>.s3.amazonaws.com/<key>
    if (host.startsWith(`${bucket.toLowerCase()}.s3.`)) {
      const key = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
      return key || null;
    }

    // Path style: s3.<region>.amazonaws.com/<bucket>/<key>
    if (host.startsWith('s3.') && parsed.pathname.toLowerCase().startsWith(`/${bucket.toLowerCase()}/`)) {
      const key = decodeURIComponent(parsed.pathname.slice(bucket.length + 2));
      return key || null;
    }
  } catch {
    return null;
  }

  return null;
}

export function toStoredObjectKey(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const key = extractS3Key(value);
  return key || value;
}

export function toPublicS3Url(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return value;
  if (isKnownS3Key(trimmed)) {
    return buildDirectS3Url(trimmed.split('?')[0]);
  }
  return value;
}

export async function uploadBufferToS3(params: {
  buffer: Buffer;
  contentType: string;
  profileType?: string | null;
  folderHint?: string | null;
  filenamePrefix?: string | null;
}): Promise<{
  key: string;
  url: string;
  bucket: string;
  region: string;
  contentType: string;
  size: number;
}> {
  const validation = validateImageBuffer(params.buffer, params.contentType);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid image file.');
  }

  const { bucket, region } = getS3Config();
  const client = getS3Client();
  const folder = resolveS3Folder(params.profileType, params.folderHint);
  const cleanPrefix = String(params.filenamePrefix || 'asset')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 40) || 'asset';
  const uniqueId = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const key = `${folder}/${cleanPrefix}_${uniqueId}.${validation.ext}`;

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: params.buffer,
      ContentType: validation.normalizedMime,
      CacheControl: 'public, max-age=31536000, immutable',
    })
  );

  return {
    key,
    url: buildDirectS3Url(key),
    bucket,
    region,
    contentType: validation.normalizedMime,
    size: params.buffer.length,
  };
}

export async function deleteKeyFromS3(keyOrUrl: string): Promise<string | null> {
  const key = extractS3Key(keyOrUrl);
  if (!key) return null;

  const { bucket } = getS3Config();
  const client = getS3Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    })
  );
  return key;
}

export async function deleteKeysFromS3(keysOrUrls: string[]): Promise<string[]> {
  const keys = Array.from(
    new Set(
      keysOrUrls
        .map((item) => extractS3Key(item))
        .filter((k): k is string => Boolean(k))
    )
  );
  if (keys.length === 0) return [];

  const { bucket } = getS3Config();
  const client = getS3Client();

  if (keys.length === 1) {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: keys[0] }));
    return keys;
  }

  await client.send(
    new DeleteObjectsCommand({
      Bucket: bucket,
      Delete: {
        Objects: keys.map((Key) => ({ Key })),
        Quiet: true,
      },
    })
  );
  return keys;
}

export async function getObjectMetadataFromS3(keyOrUrl: string) {
  const key = extractS3Key(keyOrUrl);
  if (!key) throw new Error('Invalid S3 object key or URL.');

  const { bucket } = getS3Config();
  const client = getS3Client();
  const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  return {
    key,
    url: buildDirectS3Url(key),
    contentType: head.ContentType || 'application/octet-stream',
    contentLength: head.ContentLength || 0,
    lastModified: head.LastModified?.toISOString() || null,
    eTag: head.ETag || null,
  };
}

export async function getObjectStreamFromS3(keyOrUrl: string) {
  const key = extractS3Key(keyOrUrl);
  if (!key) throw new Error('Invalid S3 object key or URL.');

  const { bucket } = getS3Config();
  const client = getS3Client();
  const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return {
    key,
    body: res.Body,
    contentType: res.ContentType || 'application/octet-stream',
    contentLength: res.ContentLength,
    cacheControl: res.CacheControl || 'public, max-age=31536000, immutable',
  };
}

function mapMediaArray(arr: unknown[], transform: (val: unknown) => unknown): unknown[] {
  return arr.map((item) => {
    if (typeof item === 'string') return transform(item);
    if (item && typeof item === 'object') {
      const obj = { ...(item as Record<string, unknown>) };
      if (typeof obj.url === 'string') obj.url = transform(obj.url);
      if (typeof obj.image === 'string') obj.image = transform(obj.image);
      return obj;
    }
    return item;
  });
}

function transformStoreSettingsJson(raw: string, transform: (val: unknown) => unknown): string {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const obj = { ...(parsed as Record<string, unknown>) };
      for (const k of ['logo', 'logoUrl', 'logo_url', 'storeLogo', 'store_logo', 'favicon', 'faviconUrl', 'favicon_url']) {
        if (typeof obj[k] === 'string') obj[k] = transform(obj[k]);
      }
      return JSON.stringify(obj);
    }
  } catch {
    // Not JSON; treat as direct URL/key string
  }
  return String(transform(raw) ?? raw);
}

/**
 * Converts direct S3 URLs to object keys before saving into PostgreSQL,
 * and converts stored object keys back to direct S3 URLs when reading.
 */
export function transformTableMediaRow(
  table: string,
  row: Record<string, unknown>,
  mode: 'write' | 'read'
): Record<string, unknown> {
  if (!row || typeof row !== 'object') return row;
  const fn = mode === 'write' ? toStoredObjectKey : toPublicS3Url;
  const out: Record<string, unknown> = { ...row };

  if (table === 'products') {
    if (typeof out.image === 'string') out.image = fn(out.image);
    if (Array.isArray(out.images)) out.images = mapMediaArray(out.images, fn);
    else if (typeof out.images === 'string' && out.images.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(out.images);
        if (Array.isArray(parsed)) out.images = mapMediaArray(parsed, fn);
      } catch { /* ignore */ }
    }
    if (Array.isArray(out.shades)) out.shades = mapMediaArray(out.shades, fn);
    else if (typeof out.shades === 'string' && out.shades.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(out.shades);
        if (Array.isArray(parsed)) out.shades = mapMediaArray(parsed, fn);
      } catch { /* ignore */ }
    }
  } else if (table === 'product_shades' || table === 'categories' || table === 'subcategories') {
    if (typeof out.image === 'string') out.image = fn(out.image);
  } else if (table === 'brands') {
    if (typeof out.logo === 'string') {
      out.logo = out.id === 'salbeau_store_settings'
        ? transformStoreSettingsJson(out.logo, fn)
        : fn(out.logo);
    }
  } else if (table === 'home_banners' || table === 'banners') {
    if (typeof out.image_url === 'string') out.image_url = fn(out.image_url);
    if (typeof out.mobile_image_url === 'string') out.mobile_image_url = fn(out.mobile_image_url);
    if (typeof out.banner_image === 'string') out.banner_image = fn(out.banner_image);
  } else if (table === 'store_settings') {
    if (typeof out.logo_url === 'string') out.logo_url = fn(out.logo_url);
    if (typeof out.favicon_url === 'string') out.favicon_url = fn(out.favicon_url);
  }

  return out;
}

export function collectS3KeysFromRow(table: string, row: Record<string, unknown> | null | undefined): string[] {
  if (!row || typeof row !== 'object') return [];
  const candidates: string[] = [];

  const pushIfString = (v: unknown) => {
    if (typeof v === 'string' && v.trim()) candidates.push(v.trim());
  };

  if (table === 'products') {
    pushIfString(row.image);
    if (Array.isArray(row.images)) {
      for (const item of row.images) {
        if (typeof item === 'string') pushIfString(item);
        else if (item && typeof item === 'object') {
          pushIfString((item as Record<string, unknown>).url);
          pushIfString((item as Record<string, unknown>).image);
        }
      }
    }
    if (Array.isArray(row.shades)) {
      for (const s of row.shades) {
        if (s && typeof s === 'object') pushIfString((s as Record<string, unknown>).image);
      }
    }
  } else if (table === 'product_shades' || table === 'categories' || table === 'subcategories') {
    pushIfString(row.image);
  } else if (table === 'brands') {
    if (row.id === 'salbeau_store_settings' && typeof row.logo === 'string') {
      try {
        const parsed = JSON.parse(row.logo) as Record<string, unknown>;
        for (const k of ['logo', 'logoUrl', 'logo_url', 'storeLogo', 'store_logo', 'favicon', 'faviconUrl', 'favicon_url']) {
          pushIfString(parsed[k]);
        }
      } catch {
        pushIfString(row.logo);
      }
    } else {
      pushIfString(row.logo);
    }
  } else if (table === 'home_banners' || table === 'banners') {
    pushIfString(row.image_url);
    pushIfString(row.mobile_image_url);
    pushIfString(row.banner_image);
  } else if (table === 'store_settings') {
    pushIfString(row.logo_url);
    pushIfString(row.favicon_url);
  }

  return Array.from(
    new Set(candidates.map((c) => extractS3Key(c)).filter((k): k is string => Boolean(k)))
  );
}

const ALLOWED_EXCEL_MIME_TYPES = new Set([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/octet-stream',
]);

export function validateExcelBuffer(
  buffer: Buffer,
  mimeType: string,
  fileName: string
): { valid: boolean; error?: string; normalizedMime: string; safeFileName: string } {
  const safeFileName = String(fileName || 'import.xlsx')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
  const lowerName = safeFileName.toLowerCase();

  if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls')) {
    return {
      valid: false,
      error: 'Only .xlsx and .xls Excel files are allowed.',
      normalizedMime: mimeType,
      safeFileName,
    };
  }

  const normalizedMime = String(mimeType || '').toLowerCase().split(';')[0].trim() ||
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  if (!ALLOWED_EXCEL_MIME_TYPES.has(normalizedMime)) {
    return {
      valid: false,
      error: `Unsupported Excel MIME type (${normalizedMime}).`,
      normalizedMime,
      safeFileName,
    };
  }

  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'Excel file is empty.', normalizedMime, safeFileName };
  }

  if (buffer.length > MAX_EXCEL_BYTES) {
    return {
      valid: false,
      error: `Excel file exceeds maximum allowed size of ${Math.round(MAX_EXCEL_BYTES / (1024 * 1024))} MB.`,
      normalizedMime,
      safeFileName,
    };
  }

  return { valid: true, normalizedMime, safeFileName };
}

/**
 * Enforces that all ops-data Excel keys reside strictly inside `excel-imports/`.
 */
export function resolveExcelImportKey(keyOrPath: string): string {
  const clean = String(keyOrPath || '').trim().replace(/^\/+/, '').split('?')[0];
  if (!clean.startsWith(EXCEL_IMPORTS_PREFIX) || clean.includes('..')) {
    throw new Error('Access denied: ops-data operations are restricted exclusively to excel-imports/.');
  }
  return clean;
}

export async function uploadExcelToOpsS3(params: {
  buffer: Buffer;
  contentType: string;
  fileName: string;
}): Promise<{
  key: string;
  bucket: string;
  region: string;
  contentType: string;
  size: number;
  fileName: string;
}> {
  const validation = validateExcelBuffer(params.buffer, params.contentType, params.fileName);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid Excel file.');
  }

  const { bucket, region } = getOpsS3Config();
  const client = getOpsS3Client();
  const key = `${EXCEL_IMPORTS_PREFIX}${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${validation.safeFileName}`;

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: params.buffer,
      ContentType: validation.normalizedMime,
    })
  );

  return {
    key,
    bucket,
    region,
    contentType: validation.normalizedMime,
    size: params.buffer.length,
    fileName: validation.safeFileName,
  };
}

export async function downloadExcelFromOpsS3(keyOrPath: string) {
  const key = resolveExcelImportKey(keyOrPath);
  const { bucket } = getOpsS3Config();
  const client = getOpsS3Client();
  const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return {
    key,
    bucket,
    body: res.Body,
    contentType: res.ContentType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    contentLength: res.ContentLength,
    fileName: key.slice(EXCEL_IMPORTS_PREFIX.length),
  };
}

export async function deleteExcelFromOpsS3(keyOrPath: string): Promise<string> {
  const key = resolveExcelImportKey(keyOrPath);
  const { bucket } = getOpsS3Config();
  const client = getOpsS3Client();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  return key;
}

const ALLOWED_PRIVATE_DOC_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const PRIVATE_DOC_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const PRIVATE_DOCS_PREFIXES = ['b2b-kyc/', 'delivery-proofs/'];

export function isValidPrivateDocKey(key: string): boolean {
  const clean = String(key || '').trim().replace(/^\/+/, '').split('?')[0];
  if (!clean || clean.includes('..')) return false;
  return PRIVATE_DOCS_PREFIXES.some((prefix) => clean.startsWith(prefix));
}

export function resolvePrivateDocPrefix(category: string, subFolder?: string | null): string {
  const cat = String(category || '').trim().toLowerCase();
  const sub = String(subFolder || 'general')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 50) || 'general';

  if (cat === 'delivery-proofs' || cat === 'delivery' || cat === 'delivery_proof') {
    const allowedDeliverySubs = new Set(['delivered', 'failed-delivery']);
    return `delivery-proofs/${allowedDeliverySubs.has(sub) ? sub : 'delivered'}`;
  }
  return `b2b-kyc/${sub}`;
}

export function validatePrivateDocBuffer(
  buffer: Buffer,
  mimeType: string,
  fileName = 'document'
): { valid: boolean; error?: string; normalizedMime: string; ext: string } {
  const normalizedMime = String(mimeType || '').toLowerCase().split(';')[0].trim();
  if (!ALLOWED_PRIVATE_DOC_MIME_TYPES.has(normalizedMime)) {
    return {
      valid: false,
      error: `Unsupported private document format (${normalizedMime || 'unknown'}). Allowed: JPG, PNG, WebP, PDF.`,
      normalizedMime,
      ext: 'bin',
    };
  }
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'Document file is empty.', normalizedMime, ext: 'bin' };
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      error: `Document exceeds maximum allowed size of ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB.`,
      normalizedMime,
      ext: 'bin',
    };
  }

  if (normalizedMime === 'application/pdf') {
    const isPdf = buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    if (!isPdf) {
      return { valid: false, error: `Invalid PDF file signature (${fileName}).`, normalizedMime, ext: 'pdf' };
    }
    return { valid: true, normalizedMime, ext: 'pdf' };
  }

  const imgCheck = validateImageBuffer(buffer, normalizedMime);
  if (!imgCheck.valid) return imgCheck;
  return {
    valid: true,
    normalizedMime,
    ext: PRIVATE_DOC_MIME_TO_EXT[normalizedMime] || imgCheck.ext,
  };
}

export async function uploadPrivateDocToS3(params: {
  buffer: Buffer;
  contentType: string;
  fileName?: string;
  category: 'b2b-kyc' | 'delivery-proofs';
  subFolder?: string | null;
}): Promise<{
  key: string;
  bucket: string;
  region: string;
  contentType: string;
  size: number;
}> {
  const validation = validatePrivateDocBuffer(params.buffer, params.contentType, params.fileName);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid private document.');
  }

  const { bucket, region } = getPrivateS3Config();
  const client = getPrivateS3Client();
  const prefix = resolvePrivateDocPrefix(params.category, params.subFolder);
  const key = `${prefix}/${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${validation.ext}`;

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: params.buffer,
      ContentType: validation.normalizedMime,
    })
  );

  return {
    key,
    bucket,
    region,
    contentType: validation.normalizedMime,
    size: params.buffer.length,
  };
}

export async function createPrivateDocPresignedGetUrl(key: string, expiresInSeconds = 900): Promise<string> {
  const cleanKey = String(key || '').trim().replace(/^\/+/, '').split('?')[0];
  if (!isValidPrivateDocKey(cleanKey)) {
    throw new Error('Access denied: invalid private document key.');
  }
  const { bucket } = getPrivateS3Config();
  const client = getPrivateS3Client();
  const clampedExpiry = Math.min(3600, Math.max(60, Math.floor(expiresInSeconds)));
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: bucket, Key: cleanKey }),
    { expiresIn: clampedExpiry }
  );
}

export async function createPrivateDocPresignedPutUrl(params: {
  category: 'b2b-kyc' | 'delivery-proofs';
  subFolder?: string | null;
  contentType: string;
  expiresInSeconds?: number;
}): Promise<{ key: string; presignedUrl: string; expiresIn: number }> {
  const normalizedMime = String(params.contentType || '').toLowerCase().split(';')[0].trim();
  if (!ALLOWED_PRIVATE_DOC_MIME_TYPES.has(normalizedMime)) {
    throw new Error(`Unsupported private document format (${normalizedMime || 'unknown'}).`);
  }
  const ext = PRIVATE_DOC_MIME_TO_EXT[normalizedMime] || 'bin';
  const prefix = resolvePrivateDocPrefix(params.category, params.subFolder);
  const key = `${prefix}/${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const { bucket } = getPrivateS3Config();
  const client = getPrivateS3Client();
  const expiresIn = Math.min(900, Math.max(60, Math.floor(params.expiresInSeconds || 300)));

  const presignedUrl = await getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: normalizedMime }),
    { expiresIn }
  );
  return { key, presignedUrl, expiresIn };
}

export async function downloadPrivateDocFromS3(key: string) {
  const cleanKey = String(key || '').trim().replace(/^\/+/, '').split('?')[0];
  if (!isValidPrivateDocKey(cleanKey)) {
    throw new Error('Access denied: invalid private document key.');
  }
  const { bucket } = getPrivateS3Config();
  const client = getPrivateS3Client();
  const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: cleanKey }));
  return {
    key: cleanKey,
    bucket,
    body: res.Body,
    contentType: res.ContentType || 'application/octet-stream',
    contentLength: res.ContentLength,
  };
}

export async function deletePrivateDocFromS3(key: string): Promise<string> {
  const cleanKey = String(key || '').trim().replace(/^\/+/, '').split('?')[0];
  if (!isValidPrivateDocKey(cleanKey)) {
    throw new Error('Access denied: invalid private document key.');
  }
  const { bucket } = getPrivateS3Config();
  const client = getPrivateS3Client();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: cleanKey }));
  return cleanKey;
}
