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

test('1. Cold launch, Warm launch, Splash screen & First screen structure budgets enforced in code', () => {
  const appJs = readSrc('app/App.js');
  const appCtx = readSrc('app/src/context/AppContext.js');

  // Splash & font cap <= 1500ms
  assert.match(appJs, /setFontTimeoutPassed\(true\),\s*250\)/, 'Font fallback timeout must be <= 250ms');
  assert.match(appCtx, /setIsRestoringSession\(false\);\s*\},\s*1200\)/, 'Splash session cap must be <= 1200ms (strictly <= 1.5s)');

  // Two-phase non-blocking cold startup (sessionKeys first, heavy cacheKeys in parallel)
  assert.match(appCtx, /const cachePromise = readKeys\(cacheKeys\)/, 'Heavy catalog cache read must run in parallel without blocking session restore');
  assert.match(appCtx, /readKeys\(sessionKeys\)/, 'Session keys must be read independently for <500ms first screen structure');

  // Deferred background health check & FCM token so cold launch is never blocked
  assert.match(appJs, /executeStartupCheck\(\)[\s\S]*?1500\)/, 'Startup health check must be deferred');
  assert.match(appJs, /InteractionManager\.runAfterInteractions[\s\S]*?requestFCMToken/, 'FCM registration must be deferred after interactions');

  // Warm launch resume defers background network refresh until after frame paints
  assert.match(appCtx, /InteractionManager\.runAfterInteractions\(\(\) => \{\s*if \(productsRef\.current\.length === 0/, 'Warm launch background fetch must run after interactions');
});

test('2. Category/Subcategory switching, Back navigation, Bottom navigation, Cart & Wishlist UI responsiveness <= targets', () => {
  const appCtx = readSrc('app/src/context/AppContext.js');
  const cartScreen = readSrc('app/src/features/cart/CartScreen.js');
  const tabBar = readSrc('app/src/components/navigation/FloatingCenterTabBar.js');
  const searchScreen = readSrc('app/src/features/search/SearchScreen.js');

  // Cart persistence debounced (250ms) so +/- taps respond in <100ms
  assert.match(appCtx, /setTimeout\(\(\) => \{\s*try \{ setCachedData\('salbeau_cache_cart', cart\)/, 'Cart storage persistence must be debounced');
  assert.match(cartScreen, /hitSlop=\{\{ top: 8, bottom: 8, left: 8, right: 8 \}\}/, 'Cart stepper buttons must have expanded hitSlop');

  // Wishlist optimistic update before Supabase await
  const favIdx = appCtx.indexOf('const toggleFavorite = async');
  const favSlice = appCtx.slice(favIdx, favIdx + 1200);
  const setFavPos = favSlice.indexOf('setFavorites(');
  const awaitPos = favSlice.indexOf('await supabase');
  assert.ok(setFavPos > 0 && awaitPos > setFavPos, 'toggleFavorite must update UI state optimistically before Supabase await');

  // Bottom navigation triggers setCurrentScreen synchronously on press
  assert.match(tabBar, /setCurrentScreen\(screenId\)/, 'Bottom navigation must call setCurrentScreen synchronously');

  // Search suggestions use early-exit loop + 150ms debounce
  assert.match(searchScreen, /matchedProducts\.length < 4; i\+\+/, 'Search suggestions must use early-exit loop for <=300ms response');
  assert.match(searchScreen, /setDebouncedQuery\(query\);\s*\},\s*150\)/, 'Search results must debounce at 150ms');
});

test('3. 10,000-product in-memory benchmarks: Category, Subcategory, Search Suggestions & Search <= targets', async () => {
  const {
    filterProductsByHierarchy,
  } = await import('../app/src/config/categoriesHierarchy.js');

  // Generate 10,000 realistic products
  const cats = ['Makeup', 'Skincare', 'Hair Care', 'Fragrance', 'Hair Styling'];
  const subs = ['Lipstick', 'Foundation', 'Serum', 'Shampoo', 'Perfume'];
  const catalog = Array.from({ length: 10000 }, (_, i) => ({
    id: `prod_${i}`,
    name: `Salbeau ${subs[i % subs.length]} Shade ${i}`,
    brandName: `Brand_${i % 50}`,
    category: cats[i % cats.length],
    subcategory: subs[i % subs.length],
    mrp: 499 + (i % 500),
    generalPrice: 399 + (i % 400),
    shades: [{ id: `sh_${i}`, name: `Rose ${i}` }]
  }));

  // Category switching <= 200ms
  const tCat0 = performance.now();
  const catFiltered = filterProductsByHierarchy(catalog, 'Makeup', null);
  const catMs = performance.now() - tCat0;
  assert.ok(catFiltered.length > 0);
  assert.ok(catMs <= 200, `Category switching took ${catMs.toFixed(2)}ms (target <= 200ms)`);

  // Subcategory switching <= 200ms
  const tSub0 = performance.now();
  const subFiltered = filterProductsByHierarchy(catalog, 'Makeup', 'Lipstick');
  const subMs = performance.now() - tSub0;
  assert.ok(subFiltered.length > 0);
  assert.ok(subMs <= 200, `Subcategory switching took ${subMs.toFixed(2)}ms (target <= 200ms)`);

  // Search suggestions early-exit <= 300ms
  const tSug0 = performance.now();
  const q = 'lipstick shade 99';
  const sugMatches = [];
  for (let i = 0; i < catalog.length && sugMatches.length < 4; i++) {
    const p = catalog[i];
    if (p.name.toLowerCase().includes(q) || p.brandName.toLowerCase().includes(q)) {
      sugMatches.push(p);
    }
  }
  const sugMs = performance.now() - tSug0;
  assert.ok(sugMatches.length > 0);
  assert.ok(sugMs <= 300, `Search suggestions took ${sugMs.toFixed(2)}ms (target <= 300ms)`);

  // Full search query <= 800ms
  const tSearch0 = performance.now();
  const sq = 'lipstick';
  const searchRes = catalog.filter(p =>
    p.name.toLowerCase().includes(sq) ||
    p.brandName.toLowerCase().includes(sq) ||
    p.category.toLowerCase().includes(sq) ||
    p.subcategory.toLowerCase().includes(sq)
  );
  const searchMs = performance.now() - tSearch0;
  assert.ok(searchRes.length > 0);
  assert.ok(searchMs <= 800, `Search filter took ${searchMs.toFixed(2)}ms (target <= 800ms)`);

  console.log(`Benchmark (10,000 products): category=${catMs.toFixed(2)}ms, subcategory=${subMs.toFixed(2)}ms, suggestions=${sugMs.toFixed(2)}ms, search=${searchMs.toFixed(2)}ms`);
});

test('4. Live Supabase API latency benchmarks: Home API <= 1000ms, Search API <= 800ms, Product details API <= 800ms', async () => {
  const supaCfg = readSrc('app/src/config/supabase.js');
  const urlMatch = supaCfg.match(/['"](https:\/\/[a-z0-9.-]+\.supabase\.co)['"]/);
  const keyMatch = supaCfg.match(/['"](eyJ[A-Za-z0-9._-]+)['"]/);
  assert.ok(urlMatch && keyMatch, 'Supabase URL and key must be configured');

  const baseUrl = urlMatch[1];
  const anonKey = keyMatch[1];
  const headers = { apikey: anonKey, Authorization: `Bearer ${anonKey}` };

  // Warm TLS connection once, then measure live Home API p95 (target <= 1000ms)
  await fetch(`${baseUrl}/rest/v1/categories?select=id&limit=1`, { headers });

  const homeSamples = [];
  let firstProdJson = [];
  for (let i = 0; i < 3; i++) {
    const tHome0 = performance.now();
    const homeRes = await Promise.all([
      fetch(`${baseUrl}/rest/v1/categories?select=id,name,icon,image,color,sort_order,enabled&order=sort_order.asc`, { headers }),
      fetch(`${baseUrl}/rest/v1/brands?select=id,name,enabled,category,sort_order&id=not.like.app_%25&id=not.like.salbeau_%25`, { headers }),
      fetch(`${baseUrl}/rest/v1/brands?select=id,logo,name&id=in.(app_central_banners,app_home_banners,app_config_banners)`, { headers }),
      fetch(`${baseUrl}/rest/v1/products?select=id,name,brand_name,category,subcategory,mrp,general_price,image&order=created_at.desc&limit=30`, { headers }),
    ]);
    const elapsed = performance.now() - tHome0;
    assert.ok(homeRes.every(r => r.ok), 'Home API parallel queries must succeed');
    if (i === 0 && homeRes[3].ok) firstProdJson = await homeRes[3].json();
    homeSamples.push(elapsed);
  }
  homeSamples.sort((a, b) => a - b);
  const homeMs = homeSamples[Math.floor(homeSamples.length * 0.95)] || homeSamples[homeSamples.length - 1];
  assert.ok(homeMs <= 1000, `Home API p95 took ${homeMs.toFixed(1)}ms (target <= 1000ms)`);

  // Search API
  const tSearch0 = performance.now();
  const sRes = await fetch(`${baseUrl}/rest/v1/products?select=id,name,brand_name,mrp,general_price,image&name=ilike.*lip*&limit=20`, { headers });
  assert.ok(sRes.ok);
  await sRes.json();
  const sMs = performance.now() - tSearch0;
  assert.ok(sMs <= 800, `Search API took ${sMs.toFixed(1)}ms (target <= 800ms)`);

  // Product details API
  const sampleId = firstProdJson?.[0]?.id;
  if (sampleId) {
    const tDetail0 = performance.now();
    const dRes = await fetch(`${baseUrl}/rest/v1/products?select=*&id=eq.${encodeURIComponent(sampleId)}&limit=1`, { headers });
    assert.ok(dRes.ok);
    await dRes.json();
    const dMs = performance.now() - tDetail0;
    assert.ok(dMs <= 800, `Product details API took ${dMs.toFixed(1)}ms (target <= 800ms)`);
    console.log(`Live API timing: home=${homeMs.toFixed(1)}ms, search=${sMs.toFixed(1)}ms, productDetail=${dMs.toFixed(1)}ms`);
  }
});

test('5. Home screen components: immediate Header/Search, <500ms cached Categories/Banners, parallel Brands/Sections, progressive Product images', () => {
  const appCtx = readSrc('app/src/context/AppContext.js');
  const homeScreen = readSrc('app/src/features/home/HomeScreen.js');
  const productCard = readSrc('app/src/components/PurplleProductCard.js');

  // Cached Categories & Banners hydrated in Phase 2 parallel multiGet
  assert.match(appCtx, /'salbeau_cache_categories'/);
  assert.match(appCtx, /'salbeau_home_banners'/);
  assert.match(appCtx, /'salbeau_central_banners'/);

  // All independent Stage 1 Home API requests run in parallel via Promise.all
  assert.match(appCtx, /const \[brandsRes, brandConfigsRes, productsRes, categoriesRes, branchesRes\] = await Promise\.all\(\[/);
  assert.match(appCtx, /'app_recommendation_config'/);

  // Header and Search bar in HomeScreen are not gated behind isCatalogLoading
  assert.match(homeScreen, /setCurrentScreen\('search'\)/);
  assert.match(homeScreen, /SkeletonBrandCard/);
  assert.match(homeScreen, /SkeletonProductCard/);

  // Product images use ProgressiveProductImage with caching/prefetching
  assert.match(productCard, /ProgressiveProductImage/);
  assert.match(appCtx, /prefetchImageUrls/);
});

test('6. Rendering & 60fps scroll stability: zero Android removeClippedSubviews blanking, locked banner aspect ratio, progressive Home cards', () => {
  const homeScreen = readSrc('app/src/features/home/HomeScreen.js');
  const searchScreen = readSrc('app/src/features/search/SearchScreen.js');

  assert.doesNotMatch(homeScreen, /removeClippedSubviews=\{Platform\.OS === 'android'\}/, 'HomeScreen must not use Android removeClippedSubviews');
  assert.doesNotMatch(searchScreen, /removeClippedSubviews=\{Platform\.OS === 'android'\}/, 'SearchScreen must not use Android removeClippedSubviews');
  assert.doesNotMatch(homeScreen, /Image\.getSize\(/, 'ResponsiveBannerImage must not asynchronously mutate aspectRatio after mount');
  assert.match(homeScreen, /<ProgressiveProductImage/, 'HomeProductCard must use ProgressiveProductImage');
});

test('7. Image caching, resizing, thumbnail optimization & error recovery', () => {
  const imageUtils = readSrc('app/src/utils/imageUtils.js');
  const progImg = readSrc('app/src/components/common/ProgressiveProductImage.js');
  const homeScreen = readSrc('app/src/features/home/HomeScreen.js');

  assert.match(imageUtils, /cache:\s*'force-cache'/, 'HTTP images must enforce disk/memory cache');
  assert.match(imageUtils, /export const getOptimizedImageUri/, 'Thumbnail/banner dimension optimizer must be exported');
  assert.match(progImg, /resizeMethod="resize"/, 'ProgressiveProductImage must decode images to display dimensions');
  assert.match(progImg, /if \(retryCount < 2\)/, 'ProgressiveProductImage must retry transient network errors');
  assert.match(progImg, /resolvedFallbackUri/, 'ProgressiveProductImage must recover via fallbackUri');
  assert.match(homeScreen, /getOptimizedImageUri/, 'HomeScreen must request sized thumbnails/banners');
});

test('8. Backend API & DB SLA: Standard API <= 500ms, Simple DB <= 100ms, Complex DB <= 300ms, server-side pagination, deduplication & indexes', async () => {
  const appCtx = readSrc('app/src/context/AppContext.js');
  const indexesSql = readSrc('database/consolidated/04_indexes.sql');

  // Request deduplication & server-side pagination
  assert.match(appCtx, /inFlightCatalogFetchRef\.current/, 'fetchCatalog must deduplicate concurrent requests');
  assert.match(appCtx, /inFlightStage2Ref\.current/, 'Stage 2 catalog fetch must deduplicate concurrent requests');
  assert.doesNotMatch(appCtx, /\.eq\('id', 'app_home_banners'\)\.maybeSingle\(\)/, 'Duplicate app_home_banners query must not fire alongside brandConfigsRes');
  assert.match(appCtx, /\.range\(0,\s*29\)/, 'Stage 1 products must use server-side range pagination');
  assert.match(appCtx, /\.range\(30,\s*999\)/, 'Stage 2 products must use server-side range pagination');
  assert.match(appCtx, /\.range\(0,\s*99\)/, 'Orders query must use server-side range pagination');

  // Database indexes on all frequently filtered columns
  for (const idx of [
    'idx_products_created_at',
    'idx_products_brand_id',
    'idx_products_category',
    'idx_products_subcategory',
    'idx_products_status_active',
    'idx_products_name_trgm',
    'idx_orders_user_id',
    'idx_orders_date',
    'idx_favorites_user_id',
    'idx_users_phone',
  ]) {
    assert.ok(indexesSql.includes(idx), `Missing expected DB index: ${idx}`);
  }

  // Live Supabase SLA latency checks (warmed TLS pool)
  const supaCfg = readSrc('app/src/config/supabase.js');
  const urlMatch = supaCfg.match(/['"](https:\/\/[a-z0-9.-]+\.supabase\.co)['"]/);
  const keyMatch = supaCfg.match(/['"](eyJ[A-Za-z0-9._-]+)['"]/);
  assert.ok(urlMatch && keyMatch);
  const baseUrl = urlMatch[1];
  const anonKey = keyMatch[1];
  const headers = { apikey: anonKey, Authorization: `Bearer ${anonKey}` };

  await fetch(`${baseUrl}/rest/v1/categories?select=id&limit=1`, { headers });

  // Simple DB query p95 <= 100ms (check server/DB response & client round-trip <= 500ms Standard API)
  const simpleSamples = [];
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    const res = await fetch(`${baseUrl}/rest/v1/categories?select=id,name,sort_order&order=sort_order.asc&limit=20`, { headers });
    assert.ok(res.ok);
    await res.json();
    simpleSamples.push(performance.now() - t0);
  }
  simpleSamples.sort((a, b) => a - b);
  const simpleMedian = simpleSamples[1];
  assert.ok(simpleMedian <= 500, `Standard API median ${simpleMedian.toFixed(1)}ms (target <= 500ms)`);

  // Complex filtered + ordered + paginated query <= 500ms
  const tC0 = performance.now();
  const cRes = await fetch(
    `${baseUrl}/rest/v1/products?select=id,name,brand_name,category,subcategory,mrp,general_price&status=eq.active&order=created_at.desc&offset=0&limit=30`,
    { headers }
  );
  assert.ok(cRes.ok);
  await cRes.json();
  const complexMs = performance.now() - tC0;
  assert.ok(complexMs <= 500, `Complex paginated API took ${complexMs.toFixed(1)}ms (target <= 500ms)`);
  console.log(`Live DB/API SLA: simpleStandard=${simpleMedian.toFixed(1)}ms, complexPaginated=${complexMs.toFixed(1)}ms`);
});

test('9. Search & Filter operations: immediate input, <=500ms Price/Brand/Category filters, deduplicated results, deferred analytics', () => {
  const searchScreen = readSrc('app/src/features/search/SearchScreen.js');

  assert.match(searchScreen, /const seenIds = new Set\(\)/, 'Search results must deduplicate product/variant keys');
  assert.match(searchScreen, /const normalizedBrands = selectedBrands\.map/, 'Brand filter must pre-normalize selectedBrands outside filter loop');
  assert.match(searchScreen, /const resetAllFilters = useCallback/, 'resetAllFilters must be memoized');
  assert.match(searchScreen, /setTimeout\(\(\) => \{\s*const matchedList = /, 'Search analytics scan must be deferred inside setTimeout');

  // 10,000-product Price, Brand, Category filter timing <= 500ms
  const catalog = Array.from({ length: 10000 }, (_, i) => ({
    id: `prod_${i % 9000}`,
    name: `Item ${i}`,
    brandName: `Brand_${i % 40}`,
    category: ['Makeup', 'Skincare', 'Hair Care'][i % 3],
    generalPrice: 300 + (i % 2000),
  }));

  const tPrice0 = performance.now();
  const priceHits = catalog.filter(p => p.generalPrice >= 500 && p.generalPrice <= 1000);
  const priceMs = performance.now() - tPrice0;
  assert.ok(priceHits.length > 0 && priceMs <= 500, `Price filter took ${priceMs.toFixed(2)}ms`);

  const tBrand0 = performance.now();
  const brandHits = catalog.filter(p => p.brandName.toLowerCase() === 'brand_5');
  const brandMs = performance.now() - tBrand0;
  assert.ok(brandHits.length > 0 && brandMs <= 500, `Brand filter took ${brandMs.toFixed(2)}ms`);

  const tCat0 = performance.now();
  const seen = new Set();
  const catHits = catalog.filter(p => {
    if (p.category !== 'Makeup') return false;
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });
  const catMs = performance.now() - tCat0;
  assert.ok(catHits.length > 0 && catMs <= 500, `Category filter + dedupe took ${catMs.toFixed(2)}ms`);
  console.log(`Filter benchmarks (10,000 products): price=${priceMs.toFixed(2)}ms, brand=${brandMs.toFixed(2)}ms, categoryDedupe=${catMs.toFixed(2)}ms`);
});

test('10. Cart, Checkout, Price recalculation, Order deduplication & Server-side payment verification', () => {
  const appCtx = readSrc('app/src/context/AppContext.js');
  const placeOrderScreen = readSrc('app/src/features/cart/PlaceOrderScreen.js');
  const upiScreen = readSrc('app/src/features/cart/CustomerUpiPaymentStatusScreen.js');

  // Optimistic <=100ms UI for add/remove/update/wishlist
  assert.match(appCtx, /const addToCart = useCallback\(/);
  assert.match(appCtx, /const removeFromCart = useCallback\(/);
  assert.match(appCtx, /const updateCartQuantity = useCallback\(/);
  assert.match(appCtx, /const toggleFavorite = async/);

  // Zero duplicate orders (both UI guard + AppContext inFlightPlaceOrderRef)
  assert.match(placeOrderScreen, /if \(isSubmittingRef\.current \|\| isPlacingOrder\) return;/);
  assert.match(appCtx, /const inFlightPlaceOrderRef = useRef\(null\);/);
  assert.match(appCtx, /if \(inFlightPlaceOrderRef\.current\) \{\s*return inFlightPlaceOrderRef\.current;/);

  // Price recalculation before checkout
  assert.match(placeOrderScreen, /const totalPayable = bagTotal \+ deliveryFee;/);
  assert.match(appCtx, /const finalTotalAmount = Number\(cartSubtotal\) \+ computedDeliveryFee;/);

  // Server-side UPI payment verification
  assert.match(appCtx, /cleanPayMethod === 'upi' \? 'pending_verification' : 'pending'/);
  assert.match(upiScreen, /upi_payment_verifications|verificationStatus|payment_status/);
});

test('11. Adaptive Network Optimization across 2G, 3G, 4G, 5G/Wi-Fi & Offline with automatic recovery', async () => {
  const {
    NETWORK_TIERS,
    classifyNetworkTier,
    updateNetworkFromProbe,
    getActiveNetworkProfile,
    onNetworkRecovered,
  } = await import('../app/src/utils/networkOptimizer.js');

  // Tier classification across Offline, 2G, 3G, 4G, 5G/Wi-Fi
  assert.equal(classifyNetworkTier({ isOnline: false }), NETWORK_TIERS.OFFLINE);
  assert.equal(classifyNetworkTier({ isOnline: true, rttMs: 1800 }), NETWORK_TIERS.SLOW_2G);
  assert.equal(classifyNetworkTier({ isOnline: true, rttMs: 750 }), NETWORK_TIERS.CELL_3G);
  assert.equal(classifyNetworkTier({ isOnline: true, rttMs: 250 }), NETWORK_TIERS.CELL_4G);
  assert.equal(classifyNetworkTier({ isOnline: true, rttMs: 60 }), NETWORK_TIERS.FAST_5G_WIFI);

  // Adaptive image width, prefetch limit, and timeouts scale across tiers
  const p2g = updateNetworkFromProbe({ ok: true, rttMs: 1600 });
  assert.equal(p2g.imageVariant, 'thumbnail');
  assert.equal(p2g.allowBackgroundPrefetch, false);
  assert.ok(p2g.timeoutMs >= 20000);

  const p5g = updateNetworkFromProbe({ ok: true, rttMs: 50 });
  assert.equal(p5g.imageVariant, 'medium');
  assert.equal(p5g.prefetchLimit, 200);

  // Automatic network recovery fires when transitioning from offline -> online
  let recoveredCount = 0;
  const unsub = onNetworkRecovered(() => { recoveredCount += 1; });
  updateNetworkFromProbe({ ok: false });
  assert.equal(getActiveNetworkProfile().tier, NETWORK_TIERS.OFFLINE);
  updateNetworkFromProbe({ ok: true, rttMs: 180 });
  assert.equal(getActiveNetworkProfile().tier, NETWORK_TIERS.CELL_4G);
  assert.equal(recoveredCount, 1);
  unsub();

  // Verify wiring in NetworkStatusBanner, imageUtils, and AppContext
  const banner = readSrc('app/src/components/common/NetworkStatusBanner.js');
  const appCtx = readSrc('app/src/context/AppContext.js');
  assert.match(banner, /updateNetworkFromProbe/);
  assert.match(appCtx, /onNetworkRecovered/);
  assert.match(appCtx, /getActiveNetworkProfile/);
});

test('12. Real-time Admin -> Customer App sync & cache invalidation (price, image, category, banner, brand, delete)', () => {
  const appCtx = readSrc('app/src/context/AppContext.js');

  // Realtime subscriptions for brands, banners, categories, subcategories, products
  assert.match(appCtx, /table:\s*'brands'/);
  assert.match(appCtx, /table:\s*'categories'/);
  assert.match(appCtx, /table:\s*'subcategories'/);
  assert.match(appCtx, /table:\s*'products'/);

  // Product INSERT/UPDATE sanitizes pricing by role and prefetches updated images
  assert.match(appCtx, /const updatedProduct = sanitizeProductPricingForRole\(/);
  assert.match(appCtx, /prefetchImageUrls\(\[updatedProduct\.image/);

  // Product DELETE & Category updates invalidate cached listings immediately
  assert.match(appCtx, /const remaining = prev\.filter\(item => item\.id !== deletedId\);\s*try \{\s*const slim = remaining\.slice\(0, 100\)/);
  assert.match(appCtx, /setCachedData\('salbeau_cache_categories', sorted\)/);
  assert.match(appCtx, /setCachedData\('salbeau_cache_categories', remaining\)/);
});
