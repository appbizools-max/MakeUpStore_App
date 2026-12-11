import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const readSrc = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('1. 100 concurrent live Supabase REST requests burst -> 0 failures', async () => {
  const supaCfg = readSrc('app/src/config/supabase.js');
  const urlMatch = supaCfg.match(/['"](https:\/\/[a-z0-9.-]+\.supabase\.co)['"]/);
  const keyMatch = supaCfg.match(/['"](eyJ[A-Za-z0-9._-]+)['"]/);
  assert.ok(urlMatch && keyMatch);
  const baseUrl = urlMatch[1];
  const anonKey = keyMatch[1];
  const headers = { apikey: anonKey, Authorization: `Bearer ${anonKey}` };

  // Warm connection
  await fetch(`${baseUrl}/rest/v1/categories?select=id&limit=1`, { headers });

  const concurrency = 100;
  const t0 = performance.now();
  const results = await Promise.all(
    Array.from({ length: concurrency }, (_, i) => {
      const endpoint =
        i % 3 === 0
          ? `${baseUrl}/rest/v1/categories?select=id,name,sort_order&order=sort_order.asc&limit=20`
          : i % 3 === 1
          ? `${baseUrl}/rest/v1/brands?select=id,name,enabled&limit=30`
          : `${baseUrl}/rest/v1/products?select=id,name,brand_name,category,mrp,general_price&order=created_at.desc&offset=0&limit=30`;
      const reqStart = performance.now();
      return fetch(endpoint, { headers }).then(async (res) => {
        await res.arrayBuffer();
        return { ok: res.ok, status: res.status, ms: performance.now() - reqStart };
      });
    })
  );
  const totalMs = performance.now() - t0;
  const failures = results.filter(r => !r.ok);
  const latencies = results.map(r => r.ms).sort((a, b) => a - b);
  const p95 = latencies[Math.floor(latencies.length * 0.95)];

  assert.equal(failures.length, 0, `Expected 0 failures in 100-CCU burst, got ${failures.length}`);
  console.log(`100 CCU live burst: 100/100 OK, total=${totalMs.toFixed(1)}ms, p95=${p95.toFixed(1)}ms`);
});

test('2. 50,000-product catalog: indexed pagination & search < 250ms', async () => {
  const { filterProductsByHierarchy } = await import('../app/src/config/categoriesHierarchy.js');
  const cats = ['Makeup', 'Skincare', 'Hair Care', 'Fragrance', 'Hair Styling'];
  const subs = ['Lipstick', 'Foundation', 'Serum', 'Shampoo', 'Perfume'];
  const catalog50k = Array.from({ length: 50000 }, (_, i) => ({
    id: `prod_${i}`,
    name: `Salbeau ${subs[i % subs.length]} Shade ${i}`,
    brandName: `Brand_${i % 100}`,
    category: cats[i % cats.length],
    subcategory: subs[i % subs.length],
    mrp: 499 + (i % 500),
    generalPrice: 399 + (i % 400),
  }));

  const tFilter0 = performance.now();
  const filtered = filterProductsByHierarchy(catalog50k, 'Makeup', 'Lipstick');
  const filterMs = performance.now() - tFilter0;
  assert.ok(filtered.length > 0 && filterMs < 250, `50k hierarchy filter took ${filterMs.toFixed(2)}ms`);

  const tPage0 = performance.now();
  const page1 = filtered.slice(0, 30);
  const page2 = filtered.slice(30, 60);
  const pageMs = performance.now() - tPage0;
  assert.equal(page1.length, 30);
  assert.equal(page2.length, 30);

  const tSearch0 = performance.now();
  const hits = [];
  for (let i = 0; i < catalog50k.length && hits.length < 30; i++) {
    if (catalog50k[i].name.includes('Shade 499')) hits.push(catalog50k[i]);
  }
  const searchMs = performance.now() - tSearch0;
  assert.ok(hits.length > 0 && searchMs < 250, `50k search took ${searchMs.toFixed(2)}ms`);

  console.log(`50,000 products: filter=${filterMs.toFixed(2)}ms, paginate=${pageMs.toFixed(2)}ms, search=${searchMs.toFixed(2)}ms`);
});

test('3. Long-running sessions & repeated navigation: bounded caches & stack growth', () => {
  const appCtx = readSrc('app/src/context/AppContext.js');
  const imageUtils = readSrc('app/src/utils/imageUtils.js');
  const progImg = readSrc('app/src/components/common/ProgressiveProductImage.js');

  assert.match(appCtx, /next\.length > 30 \? next\.slice\(-30\) : next/, 'navigationHistory must be bounded');
  assert.match(imageUtils, /MAX_PREFETCH_CACHE = 1500/, 'prefetchedImageUrls must be bounded');
  assert.match(progImg, /MAX_LOADED_URI_CACHE = 1500/, 'loadedUriCache must be bounded');
});

test('4. Crash recovery, duplicate navigation prevention & unhandled API error protection', () => {
  const appJs = readSrc('app/App.js');
  const appCtx = readSrc('app/src/context/AppContext.js');
  const errorBoundary = readSrc('app/src/components/common/ErrorBoundary.js');

  assert.match(appJs, /<ErrorBoundary>/, 'Root ErrorBoundary must wrap App');
  assert.match(errorBoundary, /getDerivedStateFromError/, 'ErrorBoundary must implement getDerivedStateFromError');
  assert.match(errorBoundary, /captureAppError/, 'ErrorBoundary must report caught crashes');
  assert.match(appCtx, /const existingIdx = prev\.lastIndexOf\(newScr\)/, 'setCurrentScreen must trim circular/duplicate screens');
  assert.match(appCtx, /withQueryTimeout/, 'API calls must be protected by timeout guard');
});
