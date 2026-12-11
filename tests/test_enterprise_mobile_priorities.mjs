import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Priority 1 & 3: App startup, banner cache hydration, and non-looping orders fetch', () => {
  const appJs = readSrc('app/App.js');
  const ctxJs = readSrc('app/src/context/AppContext.js');
  const homeJs = readSrc('app/src/features/home/HomeScreen.js');

  assert.match(appJs, /Image\.defaultProps\.fadeDuration\s*=\s*0/);
  assert.match(appJs, /bypassedOffline:\s*Boolean\(!res\.canStart\s*&&\s*res\.networkUnavailable\)/);

  // Banner cache hydration on cold start (single-batch multiGet)
  assert.match(ctxJs, /'salbeau_home_banners'/);
  assert.match(ctxJs, /'salbeau_central_banners'/);

  // fetchUserOrders must NOT depend on `orders` (prevents infinite loop)
  assert.match(ctxJs, /return ordersRef\.current;/);
  assert.match(ctxJs, /\},\s*\[userProfile\?\.phone,\s*userProfile\?\.id\]\);/);

  // HomeScreen skeleton placeholders + bannerRatioCache
  assert.match(homeJs, /bannerRatioCache/);
  assert.match(homeJs, /SkeletonProductCard/);
  assert.match(homeJs, /SkeletonBrandCard/);
});

test('Priority 2: OtpScreen supports SMS autofill, keyboard dismiss, expiry, timeout, and resend timer', () => {
  const otpJs = readSrc('app/src/features/auth/OtpScreen.js');

  assert.match(otpJs, /textContentType=\{index === 0 \? 'oneTimeCode' : 'none'\}/);
  assert.match(otpJs, /autoComplete=\{index === 0 \? 'sms-otp' : 'off'\}/);
  assert.match(otpJs, /Keyboard\.dismiss\(\)/);
  assert.match(otpJs, /if \(timerSeconds <= 0\)/);
  assert.match(otpJs, /inFlightRef\.current/);
  assert.match(otpJs, /\[isTimerRunning\]/);
  assert.match(otpJs, /new Promise\(\(_, reject\) => setTimeout\(\(\) => reject\(new Error\('TIMEOUT'\)\), 8000\)\)/);
});

test('Priority 4 & 5: Category-specific banners, brands, and strict product hierarchy filtering', async () => {
  const { filterProductsByHierarchy, isMatchCategory } = await import('../app/src/config/categoriesHierarchy.js');
  const homeJs = readSrc('app/src/features/home/HomeScreen.js');

  const sampleProducts = [
    { id: '1', name: 'Vitamin C Serum', category: 'Skincare', subcategory: 'Serums & Essences' },
    { id: '2', name: 'Matte Lipstick', category: 'Makeup', subcategory: 'Lip Makeup' },
    { id: '3', name: 'Argan Hair Oil', category: 'Hair Care', subcategory: 'Hair Oils' },
    { id: '4', name: 'Rose EDP', category: 'Fragrance', subcategory: 'Perfumes' },
    { id: '5', name: 'Uncategorized Item', category: '', subcategory: '' },
  ];

  const skincare = filterProductsByHierarchy(sampleProducts, 'Skincare', null, null);
  assert.deepEqual(skincare.map(p => p.id), ['1']);

  const makeup = filterProductsByHierarchy(sampleProducts, 'Makeup', 'Lip Makeup', null);
  assert.deepEqual(makeup.map(p => p.id), ['2']);

  assert.equal(isMatchCategory('Skin Care', 'Skincare'), true);
  assert.equal(isMatchCategory('', 'Makeup'), false);

  // HomeScreen scopes banners and brands by selected category
  assert.match(homeJs, /doesBannerMatchCategory/);
  assert.match(homeJs, /categoryScopedLayers/);
  assert.match(homeJs, /if \(catProds\.length === 0\) return \[\];/);
});

test('Priority 6 & 7: Brand scroller avoids fake duplication on <4 brands & listings support infinite scroll', () => {
  const brandScroller = readSrc('app/src/features/home/components/ContinuousBrandScroller.js');
  const listingJs = readSrc('app/src/features/category/ProductListingView.js');
  const searchJs = readSrc('app/src/features/search/SearchScreen.js');

  assert.match(brandScroller, /const shouldMarquee = normalizedBrands\.length >= 4;/);
  assert.match(brandScroller, /if \(!shouldMarquee\) return normalizedBrands;/);
  assert.match(listingJs, /layoutMeasurement\.height \+ contentOffset\.y >= contentSize\.height - 350/);
  assert.match(searchJs, /layoutMeasurement\.height \+ contentOffset\.y >= contentSize\.height - 350/);
});

test('Priority 10: 10,000-product catalog hierarchy filter & shade normalization completes in <150ms', async () => {
  const { filterProductsByHierarchy } = await import('../app/src/config/categoriesHierarchy.js');
  const { resolveShadeDisplayName } = await import('../app/src/utils/productDisplayNameUtils.js');

  const categories = ['Skincare', 'Makeup', 'Hair Care', 'Fragrance', 'Bath & Body'];
  const subcats = ['Serums & Essences', 'Lip Makeup', 'Hair Oils', 'Perfumes', 'Body Wash'];
  const largeCatalog = Array.from({ length: 10000 }, (_, i) => ({
    id: `p_${i}`,
    name: `Luxury Product ${i}`,
    category: categories[i % categories.length],
    subcategory: subcats[i % subcats.length],
    shades: [{ name: `Variant ${i % 3 + 1}`, hexColor: '#D81B60' }]
  }));

  const t0 = performance.now();
  const filtered = filterProductsByHierarchy(largeCatalog, 'Skincare', 'Serums & Essences', null);
  const sampleShade = resolveShadeDisplayName(filtered[0].shades[0]);
  const elapsedMs = performance.now() - t0;

  assert.equal(filtered.length, 2000);
  assert.equal(sampleShade, 'Hot Pink');
  assert.ok(elapsedMs < 150, `Expected <150ms for 10k catalog filter, got ${elapsedMs.toFixed(2)}ms`);
});
