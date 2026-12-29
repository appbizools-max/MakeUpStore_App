import React, { createContext, useContext, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { AppState, InteractionManager, Keyboard } from 'react-native';
import { supabase } from '../config/supabase';
import { apiRequest, API_BASE_URL, IS_POSTGRES_API_MODE, API_JWT_STORAGE_KEY } from '../config/api';
import { storage } from '../utils/storage';
import { getSafeImageUri, prefetchImageUrls, DEFAULT_CATEGORY_FALLBACKS } from '../utils/imageUtils';
import { getActiveNetworkProfile, onNetworkRecovered } from '../utils/networkOptimizer';
import { triggerLightHaptic } from '../utils/haptics';
import { setLiveCategoryHierarchy, MAIN_CATEGORIES } from '../config/categoriesHierarchy';
import {
  normalizeQuantityTiers,
  getProductTiersForRole,
  getApplicableTierForRole,
  calculateDynamicPrice,
  sanitizeProductPricingForRole,
  DEFAULT_PRICING_RULES
} from '../utils/quantityTiersUtils';
import { generateSalbeauOrderId } from '../utils/orderIdUtils';
import {
  groupBannersByLayer,
  extractActiveBogoOffers,
  calculateBogoCartSavings
} from '../utils/bannerFilterUtils';
import { getCartKey } from '../utils/cartKeyUtils';
import { resolveShadeDisplayName } from '../utils/productDisplayNameUtils';
import { isProductVisibleInChannel, getVisiblePurchaseOptionsForUser } from '../utils/purchaseOptionsUtils';
import { flattenToSellableNykaaCatalog } from '../utils/productSearchEngine';
import {
  isB2BRole,
  isUserB2BVerified,
  getEffectivePricingRole,
  fetchUserVerificationRecord,
  submitB2BVerification as apiSubmitB2BVerification
} from '../utils/b2bVerificationService';
import {
  requestFCMToken,
  setupFCMForegroundListener,
  displayLocalNotification,
  getInitialNotification,
  setupNotificationTapListener,
  clearFCMToken
} from '../utils/fcmService';
import { calculateDeliveryCharge, DEFAULT_DELIVERY_CONFIG } from '../utils/deliveryChargeCalculator';
import { captureAppError, ERROR_SEVERITY } from '../utils/errorReporter';

const AppContext = createContext();

export const parseShades = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }
  return [];
};

export const mapProductFromDb = (p) => {
  if (!p || p.is_deleted === true) return null;
  const rawShades = parseShades(p.shades).filter(s => {
    if (!s || typeof s !== 'object') return false;
    const n = String(s.color_name || s.name || s.title || s.shade || '').trim().toLowerCase();
    return (
      n &&
      n !== 'default' &&
      n !== 'default shade' &&
      n !== 'standard' &&
      n !== 'standard formulation' &&
      n !== 'n/a' &&
      n !== 'non-shade' &&
      n !== 'n/a (non-shade)' &&
      n !== 'default variant'
    );
  });
  const normalizedTiers = normalizeQuantityTiers(p.quantity_tiers || p.quantityTiers);
  const mrp = Number(p.mrp || 0);
  const addInfo = (p.additional_info && typeof p.additional_info === 'object') ? p.additional_info : ((p.additionalInfo && typeof p.additionalInfo === 'object') ? p.additionalInfo : {});
  const genPrice = Number(p.general_price !== undefined && p.general_price !== null ? p.general_price : (addInfo.general_price ?? p.generalPrice ?? mrp));
  const salonPr = Number(p.salon_price !== undefined && p.salon_price !== null ? p.salon_price : (p.salonPrice ?? mrp));
  const artistPr = Number(p.artist_price !== undefined && p.artist_price !== null ? p.artist_price : (p.artistPrice ?? mrp));
  const beauticianPr = Number(p.beautician_price !== undefined && p.beautician_price !== null ? p.beautician_price : (p.beauticianPrice ?? mrp));
  const isEnabled = (p.enabled !== undefined && p.enabled !== null)
    ? (p.enabled !== false && p.enabled !== 'false' && p.enabled !== 0)
    : (addInfo.enabled !== false && addInfo.enabled !== 'false' && addInfo.enabled !== 0);
  const publishStatus = (p.status || addInfo.status || (isEnabled ? 'published' : 'draft')).toLowerCase();

  const parentImg = getSafeImageUri(p.image, '');
  const resolvedShades = rawShades.map((s, sIdx) => {
    if (!s) return s;
    const sImg = s.image || (Array.isArray(s.images) && s.images[0] ? s.images[0] : null);
    const finalImg = sImg || parentImg || '';
    const resolvedShadeName = resolveShadeDisplayName(s, sIdx + 1) || s.name || s.color_name || `Shade ${sIdx + 1}`;
    return {
      ...s,
      name: resolvedShadeName,
      color_name: resolvedShadeName,
      shadeName: resolvedShadeName,
      sku: s.sku || (p.sku ? `${p.sku}-V${String(sIdx + 1).padStart(2, '0')}` : s.sku),
      image: finalImg,
      images: Array.isArray(s.images) && s.images.length > 0 ? s.images : (finalImg ? [finalImg] : [])
    };
  });

  return {
    id: p.id,
    name: p.name || '',
    brandId: p.brand_id || p.brandId || '',
    brandName: p.brand_name || p.brandName || '',
    category: p.category || '',
    subcategory: p.subcategory || p.sub_category || addInfo.subcategory || '',
    variantType: p.variant_type || p.variantType || p.product_type || addInfo.variant_type || addInfo.variantType || '',
    description: p.description || p.how_to_use || addInfo.description || '',
    size: addInfo.size || p.specifications?.size || p.size || '',
    netQty: addInfo.net_qty || p.specifications?.net_quantity || p.netQty || '',
    gstPercent: addInfo.gst_percent ?? p.specifications?.gst_percent ?? p.gst ?? 18,
    attributes: addInfo.attributes || p.specifications || {},
    barcode: p.barcode || '',
    mrp,
    generalPrice: genPrice,
    salonPrice: salonPr,
    artistPrice: artistPr,
    beauticianPrice: beauticianPr,
    image: parentImg,
    images: Array.isArray(p.images) && p.images.length > 0 ? p.images : (Array.isArray(addInfo.images) && addInfo.images.length > 0 ? addInfo.images : (parentImg ? [parentImg] : [])),
    shades: resolvedShades,
    quantityTiers: normalizedTiers,
    additionalInfo: addInfo,
    specifications: p.specifications || {},
    keyPoints: Array.isArray(p.key_points) ? p.key_points : (Array.isArray(p.keyPoints) ? p.keyPoints : []),
    benefits: Array.isArray(p.benefits) ? p.benefits : [],
    highlights: Array.isArray(p.highlights) ? p.highlights : [],
    ingredients: p.ingredients || {},
    howToUse: p.how_to_use || p.howToUse || '',
    searchKeywords: Array.isArray(p.search_keywords) ? p.search_keywords : (Array.isArray(p.searchKeywords) ? p.searchKeywords : []),
    searchAliases: Array.isArray(p.search_aliases) ? p.search_aliases : (Array.isArray(p.searchAliases) ? p.searchAliases : []),
    productType: p.product_type || p.productType || '',
    productFamily: p.product_family || p.productFamily || '',
    enabled: isEnabled,
    status: publishStatus,
    rating: Number(p.rating || addInfo.rating || 0),
    reviewCount: Number(p.review_count || p.reviewCount || addInfo.reviewCount || addInfo.review_count || 0),
    isTrending: Boolean(p.is_trending ?? p.isTrending ?? addInfo.isTrending ?? addInfo.is_trending ?? false),
    trendingPriority: Number(p.trending_priority ?? p.trendingPriority ?? addInfo.trendingPriority ?? addInfo.trending_priority ?? 0),
    isFeatured: Boolean(p.is_featured ?? p.isFeatured ?? addInfo.isFeatured ?? addInfo.is_featured ?? false),
    featuredPriority: Number(p.featured_priority ?? p.featuredPriority ?? addInfo.featuredPriority ?? addInfo.featured_priority ?? 0),
    isBestSeller: Boolean(p.is_bestseller ?? p.isBestSeller ?? addInfo.isBestSeller ?? addInfo.is_bestseller ?? false),
    bestSellerPriority: Number(p.bestseller_priority ?? p.bestSellerPriority ?? addInfo.bestSellerPriority ?? addInfo.bestseller_priority ?? 0),
    isRecentProduct: Boolean(p.is_recent ?? p.isRecentProduct ?? addInfo.isRecentProduct ?? addInfo.is_recent ?? addInfo.showInRecent ?? false),
    recentPriority: Number(p.recent_priority ?? p.recentPriority ?? addInfo.recentPriority ?? addInfo.recent_priority ?? 0),
    isTopRecommendation: Boolean(p.is_top_recommendation ?? p.isTopRecommendation ?? addInfo.isTopRecommendation ?? addInfo.is_top_recommendation ?? false),
    recommendationPriority: Number(p.recommendation_priority ?? p.recommendationPriority ?? addInfo.recommendationPriority ?? addInfo.recommendation_priority ?? 0),
    publishedAt: p.published_at || p.publishedAt || addInfo.publishedAt || addInfo.published_at || p.created_at || null,
    showInNewArrivals: Boolean(p.show_in_new_arrivals ?? p.showInNewArrivals ?? addInfo.showInNewArrivals ?? true),
    sort_order: Number(p.sort_order ?? p.sortOrder ?? p.display_order ?? addInfo.sort_order ?? addInfo.priority ?? 99999),
    display_order: Number(p.sort_order ?? p.sortOrder ?? p.display_order ?? addInfo.sort_order ?? addInfo.priority ?? 99999),
    priority: Number(p.sort_order ?? p.sortOrder ?? p.display_order ?? addInfo.sort_order ?? addInfo.priority ?? 99999),
    quantityDiscountEnabled: (() => {
      try {
        return Boolean(addInfo.quantityDiscountEnabled ?? p.quantity_discount_enabled ?? true);
      } catch { return true; }
    })(),
    channelVisibility: (() => {
      const rawVis = p.channel_visibility || p.channelVisibility || addInfo.channelVisibility;
      if (rawVis === 'b2b' || rawVis === 'b2c' || rawVis === 'both') return rawVis;
      const b2b = p.b2b_enabled ?? p.b2bEnabled;
      const b2c = p.b2c_enabled ?? p.b2cEnabled;
      if (b2b === false && b2c !== false) return 'b2c';
      if (b2c === false && b2b !== false) return 'b2b';
      return 'both';
    })(),
    b2bEnabled: (p.b2b_enabled ?? p.b2bEnabled) !== undefined
      ? Boolean(p.b2b_enabled ?? p.b2bEnabled)
      : ((p.channel_visibility || p.channelVisibility || addInfo.channelVisibility) !== 'b2c'),
    b2cEnabled: (p.b2c_enabled ?? p.b2cEnabled) !== undefined
      ? Boolean(p.b2c_enabled ?? p.b2cEnabled)
      : ((p.channel_visibility || p.channelVisibility || addInfo.channelVisibility) !== 'b2b'),
    purchaseOptions: (() => {
      try {
        const raw = p.purchase_options ?? p.purchaseOptions ?? addInfo.purchaseOptions;
        if (Array.isArray(raw)) return raw;
        if (typeof raw === 'string') return JSON.parse(raw);
        return [];
      } catch { return []; }
    })(),
    created_at: p.created_at || null,
    updated_at: p.updated_at || null
  };
};

const mapCategoryFromDb = (c) => ({
  id: c.id,
  name: c.name,
  icon: c.icon || '',
  image: getSafeImageUri(c.image, DEFAULT_CATEGORY_FALLBACKS.default),
  color: c.color || '#FCE4EC',
  sort_order: Number(c.sort_order || c.sortOrder || 0),
  enabled: c.enabled !== false && c.enabled !== 'false' && c.enabled !== 0,
  created_at: c.created_at || c.createdAt || null
});

export const computeOverallOrderStatus = (items, currentOrderStatus = 'placed') => {
  const normCurrent = (currentOrderStatus || '').toLowerCase().trim();
  // Preserve explicit order status set by Admin or database
  if (normCurrent && normCurrent !== 'placed') {
    return normCurrent;
  }
  if (!items || items.length === 0) return normCurrent || 'placed';

  const statuses = items.map(i => (i.status || '').toLowerCase() || 'placed');

  const allDelivered = statuses.every(s => s === 'delivered' || s === 'completed');
  if (allDelivered) return 'delivered';

  const allRejected = statuses.every(s => s === 'rejected');
  if (allRejected) return 'rejected';

  const allCancelled = statuses.every(s => s === 'cancelled');
  if (allCancelled) return 'cancelled';

  const deliveredCount = statuses.filter(s => s === 'delivered' || s === 'completed').length;
  const rejectedCount = statuses.filter(s => s === 'rejected').length;
  const cancelledCount = statuses.filter(s => s === 'cancelled').length;
  const processingCount = statuses.filter(s =>
    ['processing', 'placed', 'pending_fulfillment', 'confirmed', 'packing', 'ready_to_dispatch', 'out_for_delivery'].includes(s)
  ).length;

  if (deliveredCount > 0) {
    if (processingCount > 0) return 'partially_delivered';
    if (rejectedCount > 0 && cancelledCount === 0) return 'partially_delivered_rejected';
    if (cancelledCount > 0 && rejectedCount === 0) return 'partially_delivered_cancelled';
    return 'partially_delivered';
  }

  // Preserve explicit standard lifecycle stages set by Admin
  if (['confirmed', 'packing', 'ready_to_dispatch', 'out_for_delivery', 'placed', 'delivered', 'completed'].includes(normCurrent)) {
    return normCurrent;
  }

  if (processingCount > 0) {
    return 'processing';
  }

  if (processingCount === 0) {
    if (rejectedCount >= cancelledCount) return 'rejected';
    return 'cancelled';
  }

  return normCurrent || 'placed';
};

const mapOrderFromDb = (o) => {
  if (!o) return null;
  let rawItems = o.items || [];
  if (typeof rawItems === 'string') {
    try { rawItems = JSON.parse(rawItems); } catch { rawItems = []; }
  }
  if (!Array.isArray(rawItems)) rawItems = [];

  const dbStatus = (o.status || 'placed').toLowerCase().trim();

  const itemsWithStatus = rawItems.map(item => {
    if (!item) return { status: 'placed', quantity: 1 };
    let itemSt = item.status ? item.status.toLowerCase() : '';
    if (!itemSt || itemSt === 'placed') {
      itemSt = dbStatus.includes('partially') ? 'processing' : dbStatus;
    }
    const resolvedName = item.product?.name || item.product_name || item.name || 'Cosmetic Product';
    const resolvedBrand = item.product?.brandName || item.brand_name || item.brandName || item.brand || '';
    const resolvedImage = item.product?.image || item.product_image || item.image || '';
    const resolvedSku = item.sku || item.product?.sku || '';
    const resolvedShadeName = item.shade?.name || item.shade_name || item.shadeName || (typeof item.shade === 'string' ? item.shade : '');
    const resolvedUnitPrice = Number(item.unitPrice ?? item.unit_price ?? item.price ?? 0);
    const resolvedQty = Number(item.quantity || 1);
    const resolvedLineTotal = Number(item.lineTotal ?? item.line_total ?? (resolvedUnitPrice * resolvedQty));

    return {
      ...item,
      productId: item.productId || item.product_id || item.product?.id || null,
      product: item.product || {
        id: item.product_id || item.productId || null,
        name: resolvedName,
        brandName: resolvedBrand,
        image: resolvedImage,
        sku: resolvedSku,
      },
      name: resolvedName,
      brandName: resolvedBrand,
      image: resolvedImage,
      sku: resolvedSku,
      shadeName: resolvedShadeName,
      shade: item.shade || (resolvedShadeName ? { name: resolvedShadeName } : null),
      quantity: resolvedQty,
      unitPrice: resolvedUnitPrice,
      lineTotal: resolvedLineTotal,
      status: itemSt,
      rejectionReason: item.rejectionReason || o.rejection_reason || ''
    };
  });

  const computedStatus = (dbStatus && dbStatus !== 'placed')
    ? dbStatus
    : computeOverallOrderStatus(itemsWithStatus, dbStatus);

  // Safe shipments parser
  let shipmentsMeta = {};
  if (o.shipments) {
    if (typeof o.shipments === 'object' && !Array.isArray(o.shipments)) {
      shipmentsMeta = o.shipments;
    } else if (Array.isArray(o.shipments) && o.shipments.length > 0 && typeof o.shipments[0] === 'object') {
      shipmentsMeta = o.shipments[0];
    } else if (typeof o.shipments === 'string') {
      try { shipmentsMeta = JSON.parse(o.shipments); } catch { }
    }
  }

  // Safe payment status and payment method mapping
  const shipPayStatus = String(shipmentsMeta.paymentStatus || '').toLowerCase().trim();
  const rawPayStatus = (o.payment_status || shipPayStatus || o.internal_status || '').toLowerCase().trim();
  const rawVerifStatus = String(o.verification_status || shipmentsMeta.verificationStatus || '').toUpperCase().trim();
  const isPaid = ['paid', 'completed', 'collected', 'cash_collected'].includes(rawPayStatus) || ['paid', 'completed', 'collected', 'cash_collected'].includes(shipPayStatus) || rawVerifStatus === 'VERIFIED';
  const paymentStatus = isPaid ? 'paid' : (rawPayStatus === 'partially_paid' ? 'partially_paid' : 'pending');
  const paymentMethod = (o.payment_method || shipmentsMeta.paymentMethod || 'cash').toLowerCase().trim();

  // Parse status_history safely
  let parsedHistory = [];
  if (o.status_history) {
    if (Array.isArray(o.status_history)) parsedHistory = o.status_history;
    else if (typeof o.status_history === 'string') {
      try { parsedHistory = JSON.parse(o.status_history); } catch { parsedHistory = []; }
    }
  }

  return {
    id: o.order_number || o.orderNumber || o.id,
    dbId: o.id,
    orderNumber: o.order_number || o.orderNumber || o.id,
    userId: o.user_id || o.userId || null,
    userName: o.customer_name || o.user_name || o.userName,
    phone: o.customer_phone || o.phone,
    avatar: o.avatar,
    itemDescription: o.item_description || o.itemDescription,
    userRole: o.user_role || o.userRole,
    branch: o.branch,
    deliveryType: o.delivery_type || o.deliveryType || 'delivery',
    deliveryAddress: o.delivery_address || o.deliveryAddress,
    shippingAddress: o.shipping_address || o.shippingAddress || null,
    deliveryInstructions: o.delivery_instructions || o.deliveryInstructions || '',
    subtotal: Number(o.subtotal || 0),
    deliveryFee: Number(o.delivery_fee || o.deliveryFee || 0),
    totalAmount: Number(o.total_amount || o.totalAmount || 0),
    status: computedStatus,
    paymentStatus,
    paymentMethod,
    assignedEmployeeId: o.assigned_employee_id || shipmentsMeta.assignedEmployeeId || null,
    assignedEmployeeName: o.assigned_employee_name || shipmentsMeta.assignedEmployeeName || null,
    statusHistory: parsedHistory,
    rejectionReason: o.rejection_reason || o.rejectionReason || '',
    placedAt: o.placed_at || o.placedAt || o.created_at || o.date,
    date: o.created_at || o.date || o.placed_at,
    items: itemsWithStatus,
    shipments: shipmentsMeta
  };
};

const DEFAULT_HOME_SECTIONS = {
  branchBar: true,
  pricingRoleBanner: true,
  heroPromoBanner: true,
  shopCategories: true,
  featuredBrands: true,
  bestSellers: true,
};

export const DEFAULT_RECOMMENDATION_CONFIG = {
  enabled: true,
  maxAddOns: 8,
  maxRelevant: 8,
  minRelevance: 'auto',
  frequentlyBoughtTogether: true,
  popularProductsFallback: true,
};

export const AUTH_SESSION_KEY = 'salbeau_auth_session';

const getCachedData = (key, fallback) => {
  try {
    const memorySaved = storage.getSync(key);
    if (memorySaved) {
      const parsed = JSON.parse(memorySaved);
      if (parsed !== undefined && parsed !== null) return parsed;
    }
  } catch (e) { }
  return fallback;
};

const setCachedData = (key, val) => {
  try {
    const serialized = JSON.stringify(val);
    // Guard AsyncStorage against oversized (> 1.5MB) cache payloads that cause startup lag
    if (serialized && serialized.length <= 1500000) {
      storage.setItem(key, serialized);
    }
  } catch (e) { }
};

export const EMPTY_USER_PROFILE = {
  id: null,
  name: '',
  phone: '',
  email: '',
  pincode: '',
  city: '',
  state: '',
  role: 'general',
  businessName: '',
  gstNo: '',
  certificationId: '',
  address: '',
  isProfileComplete: false,
  verificationStatus: 'not_submitted',
  b2bVerified: false,
  verificationSubmittedAt: null,
  verificationApprovedAt: null,
  verificationRejectedAt: null,
  verifiedBy: null,
  rejectionReason: null
};

const getInitialAuthSession = () => {
  try {
    const memorySaved = storage.getSync(AUTH_SESSION_KEY);
    if (memorySaved) {
      const parsed = JSON.parse(memorySaved);
      if (parsed && parsed.phone && parsed.isProfileComplete) {
        return parsed;
      }
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(AUTH_SESSION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.phone && parsed.isProfileComplete) {
          return parsed;
        }
      }
    }
  } catch (e) { }
  return null;
};

export const DEFAULT_HOME_BANNERS = [];


export const DEFAULT_STORE_SETTINGS = {
  identity: {
    storeName: 'Salbeau',
    tagline: 'Luxury Beauty & Salon Cosmetics Store',
    contactEmail: 'contact@salbeau.com',
    supportPhone: '',
    hqAddress: 'The Makeup Store, Vishakapatnam',
    currencySymbol: '₹'
  },
  delivery: {
    pricingModel: 'default_free', // 'default_free' | 'always_free' | 'per_km' | 'order_value' | 'fixed'
    isDefaultFree: true,
    isFreeDeliveryAll: false,
    fixedDeliveryFee: 49,
    standardDeliveryFee: 49,
    perKmRate: 3, // ₹3 per km
    baseDistanceKm: 2, // First 2 km
    baseDeliveryCharge: 20, // ₹20 base fee
    maxDeliveryDistanceKm: 50,
    freeDeliveryThreshold: 500, // Free above ₹500
    enableFreeDeliveryThreshold: true,
    estimatedDeliveryTime: 'Same Day / 24-48 Hours',
    minOrderAmount: 0,
  },
  payments: {
    allowCod: true,
    allowUpi: true,
    upiId: '',
    upiName: 'Salbeau MakeUpStore',
    upiQrCodeUrl: '',
    maxCodLimit: 5000,
  },
  operations: {
    isAcceptingOrders: true,
    pauseOrdersNotice: 'We are temporarily not taking new orders. Please check back shortly.',
    announcementEnabled: false,
    announcementMessage: '✨ Welcome to Salbeau Luxury Cosmetics! Enjoy Free Shipping on orders above ₹499.',
    announcementType: 'info',
  },
  policies: {
    cancellationWindowMinutes: 30,
    allowCustomerSelfCancel: true,
  }
};

export const AppProvider = ({ children }) => {
  const initialSession = useMemo(() => getInitialAuthSession(), []);

  const [currentScreen, _setCurrentScreen] = useState(() => {
    const session = getInitialAuthSession();
    if (session && session.phone && session.isProfileComplete) {
      return 'home';
    }
    return 'splash';
  });
  const [previousScreen, setPreviousScreen] = useState('home');

  // Robust Navigation History Stack for Back Button & Deep Linking
  const [navigationHistory, setNavigationHistory] = useState(() => {
    const session = getInitialAuthSession();
    if (session && session.phone && session.isProfileComplete) {
      return ['home'];
    }
    return ['home'];
  });

  const navigateTo = useCallback((screen, { replace = false } = {}) => {
    if (!screen) return;
    _setCurrentScreen(screen);
    setNavigationHistory(prev => {
      if (prev[prev.length - 1] === screen && !replace) return prev;
      if (replace) {
        const copy = [...prev];
        if (copy.length > 0) copy[copy.length - 1] = screen;
        else copy.push(screen);
        return copy;
      }
      const next = [...prev, screen];
      return next.length > 30 ? next.slice(-30) : next;
    });
  }, []);

  const navigationHistoryRef = useRef(navigationHistory);
  useEffect(() => {
    navigationHistoryRef.current = navigationHistory;
  }, [navigationHistory]);

  const goBack = useCallback(() => {
    triggerLightHaptic();
    Keyboard.dismiss();
    const prev = navigationHistoryRef.current || [];
    if (prev.length <= 1) {
      const current = currentScreenRef.current;
      if (current && current !== 'home' && current !== 'login' && current !== 'delivery_dashboard' && current !== 'splash') {
        currentScreenRef.current = 'home';
        navigationHistoryRef.current = ['home'];
        _setCurrentScreen('home');
        setNavigationHistory(['home']);
      }
      return;
    }
    const nextStack = prev.slice(0, prev.length - 1);
    const targetScreen = nextStack[nextStack.length - 1];
    currentScreenRef.current = targetScreen;
    navigationHistoryRef.current = nextStack;
    _setCurrentScreen(targetScreen);
    setNavigationHistory(nextStack);
  }, []);

  const currentScreenRef = useRef(currentScreen);
  useEffect(() => {
    currentScreenRef.current = currentScreen;
  }, [currentScreen]);

  const setCurrentScreen = useCallback((newScrOrUpdater) => {
    if (!newScrOrUpdater) return;
    triggerLightHaptic();
    const prevScreen = currentScreenRef.current;
    const newScr = typeof newScrOrUpdater === 'function'
      ? newScrOrUpdater(prevScreen)
      : newScrOrUpdater;

    if (!newScr || typeof newScr !== 'string') return;
    if (newScr !== prevScreen) {
      Keyboard.dismiss();
    }

    currentScreenRef.current = newScr;
    _setCurrentScreen(prev => {
      if (prev !== newScr && prev !== 'splash') {
        setPreviousScreen(prev);
      }
      return newScr;
    });

    setNavigationHistory(prev => {
      if (prev[prev.length - 1] === newScr) return prev;

      // 1. Reset root to 'home' when Home tab is selected
      if (newScr === 'home') {
        return ['home'];
      }

      // 2. Primary root tabs: keep Home as base so back returns to Home
      const rootTabs = ['category', 'search', 'orders', 'profile', 'wishlist'];
      if (rootTabs.includes(newScr)) {
        return ['home', newScr];
      }

      // 3. Prevent circular stacks: if navigating to a screen already in stack, trim back to it
      const existingIdx = prev.lastIndexOf(newScr);
      if (existingIdx !== -1) {
        return prev.slice(0, existingIdx + 1);
      }

      // 4. Detail / Child screens (product, cart, checkout, order_details, etc.) push onto stack (bounded)
      const next = [...prev, newScr];
      return next.length > 30 ? next.slice(-30) : next;
    });
  }, []);

  // Secure Deep Linking State
  const [pendingNotificationDeepLink, setPendingNotificationDeepLink] = useState(null);

  const [currentUpiOrder, setCurrentUpiOrder] = useState(null);
  const [storeSettings, setStoreSettings] = useState(() => {
    try {
      const saved = storage.getSync('salbeau_store_settings_cache') || (typeof localStorage !== 'undefined' ? (localStorage.getItem('salbeau_store_settings_cache') || localStorage.getItem('salbeau_admin_cache_general_settings')) : null);
      if (saved) {
        const parsed = typeof saved === 'string' ? JSON.parse(saved) : saved;
        if (parsed && typeof parsed === 'object') {
          return {
            ...DEFAULT_STORE_SETTINGS,
            ...parsed,
            identity: { ...DEFAULT_STORE_SETTINGS.identity, ...(parsed.identity || {}) },
            delivery: { ...DEFAULT_STORE_SETTINGS.delivery, ...(parsed.delivery || {}) },
            payments: { ...DEFAULT_STORE_SETTINGS.payments, ...(parsed.payments || {}) },
            operations: { ...DEFAULT_STORE_SETTINGS.operations, ...(parsed.operations || {}) },
            policies: { ...DEFAULT_STORE_SETTINGS.policies, ...(parsed.policies || {}) },
          };
        }
      }
    } catch (e) { }
    return DEFAULT_STORE_SETTINGS;
  });

  const fetchStoreSettings = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('brands')
        .select('id, logo, updated_at')
        .eq('id', 'salbeau_store_settings')
        .maybeSingle();

      if (data?.logo) {
        try {
          const parsed = JSON.parse(data.logo);
          if (parsed && typeof parsed === 'object') {
            setStoreSettings(prev => ({
              ...prev,
              ...parsed,
              identity: { ...prev.identity, ...(parsed.identity || {}) },
              delivery: { ...prev.delivery, ...(parsed.delivery || {}) },
              payments: { ...prev.payments, ...(parsed.payments || {}) },
              operations: { ...prev.operations, ...(parsed.operations || {}) },
              policies: { ...prev.policies, ...(parsed.policies || {}) },
            }));
            try {
              storage.setItem('salbeau_store_settings_cache', JSON.stringify(parsed));
            } catch (_) { }
            return parsed;
          }
        } catch (_) { }
      }
    } catch (e) {
      console.warn('Error fetching store settings:', e);
    }
    return null;
  }, []);

  const getDeliveryFee = useCallback((amount = 0, distanceKm = 5) => {
    return calculateDeliveryCharge({
      orderAmount: amount,
      distanceKm,
      config: storeSettings
    });
  }, [storeSettings]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;

    const applySettingsUpdate = (settings) => {
      if (!settings || typeof settings !== 'object') return;
      setStoreSettings(prev => ({
        ...prev,
        ...settings,
        identity: { ...(prev?.identity || {}), ...(settings.identity || {}) },
        delivery: { ...(prev?.delivery || {}), ...(settings.delivery || {}) },
        payments: { ...(prev?.payments || {}), ...(settings.payments || {}) },
        operations: { ...(prev?.operations || {}), ...(settings.operations || {}) },
        policies: { ...(prev?.policies || {}), ...(settings.policies || {}) },
      }));
      try {
        storage.setItem('salbeau_store_settings_cache', JSON.stringify(settings));
      } catch (_) { }
    };

    const handleStorageSync = (e) => {
      if ((e.key === 'salbeau_general_settings_sync' || e.key === 'salbeau_store_settings_cache') && e.newValue) {
        try {
          const data = JSON.parse(e.newValue);
          const s = data?.settings || data;
          applySettingsUpdate(s);
        } catch (_) { }
      }
    };

    const handleDirectSync = (e) => {
      if (e?.detail) {
        applySettingsUpdate(e.detail);
      }
    };

    window.addEventListener('storage', handleStorageSync);
    window.addEventListener('salbeau_general_settings_update', handleDirectSync);

    return () => {
      if (typeof window.removeEventListener === 'function') {
        window.removeEventListener('storage', handleStorageSync);
        window.removeEventListener('salbeau_general_settings_update', handleDirectSync);
      }
    };
  }, []);

  const [userRole, setUserRole] = useState(() => {
    return initialSession?.role || initialSession?.profile?.role || 'general';
  });
  const [selectedBranch, setSelectedBranch] = useState('');
  const DEFAULT_PRIMARY_BRANCH = {
    id: 'br_vizag_main',
    name: 'Salbeau Cosmetics - Visakhapatnam',
    code: 'BR-VIZAG-01',
    address: 'Door No. 10-50-51, Waltair Main Rd, Opp. Lions Club Of Visakhapatnam, Ram Nagar, Visakhapatnam, Andhra Pradesh 530002',
    city: 'Visakhapatnam',
    state: 'Andhra Pradesh',
    pin_code: '530002',
    latitude: 17.71911,
    longitude: 83.31130,
    is_active: true
  };
  const [branches, setBranches] = useState(() => {
    try {
      const saved = storage.getSync('salbeau_cache_branches');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) { }
    return [DEFAULT_PRIMARY_BRANCH];
  });
  const activeBranch = useMemo(() => {
    if (!Array.isArray(branches) || branches.length === 0) return DEFAULT_PRIMARY_BRANCH;
    let chosen = null;
    if (selectedBranch) {
      chosen = branches.find(b => b.id === selectedBranch || b.name === selectedBranch || b.code === selectedBranch);
    }
    if (!chosen) {
      chosen = branches.find(b => b.is_active !== false) || branches[0];
    }
    if (chosen && (!Number.isFinite(Number(chosen.latitude)) || !Number.isFinite(Number(chosen.longitude)) || chosen.latitude === null)) {
      return { ...chosen, latitude: DEFAULT_PRIMARY_BRANCH.latitude, longitude: DEFAULT_PRIMARY_BRANCH.longitude };
    }
    return chosen || DEFAULT_PRIMARY_BRANCH;
  }, [branches, selectedBranch]);
  const [homeBanners, setHomeBanners] = useState(() => {
    try {
      const saved = storage.getSync('salbeau_home_banners');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const clean = parsed.filter(b => b.id !== 'banner_1' && b.title !== 'Glow Your Own Way');
          if (clean.length > 0) return clean;
        }
      }
    } catch (e) { }
    return DEFAULT_HOME_BANNERS;
  });

  const [allBanners, setAllBanners] = useState(() => {
    try {
      const saved = storage.getSync('salbeau_central_banners');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const clean = parsed.filter(b => b.id !== 'banner_1' && b.title !== 'Glow Your Own Way');
          if (clean.length > 0) return clean;
        }
      }
    } catch (e) { }
    return [];
  });

  const getCategoryBanner = useCallback((catIdOrName) => {
    if (!catIdOrName || !Array.isArray(allBanners)) return null;
    const norm = String(catIdOrName).trim().toLowerCase();
    return allBanners.find(b =>
      b.isActive !== false &&
      b.bannerType === 'category' &&
      (
        (b.categoryId && String(b.categoryId).trim().toLowerCase() === norm) ||
        (b.categoryName && String(b.categoryName).trim().toLowerCase() === norm) ||
        (b.destinationId && String(b.destinationId).trim().toLowerCase() === norm)
      )
    ) || null;
  }, [allBanners]);

  const getSubcategoryBanner = useCallback((subIdOrName) => {
    if (!subIdOrName || !Array.isArray(allBanners)) return null;
    const norm = String(subIdOrName).trim().toLowerCase();
    return allBanners.find(b =>
      b.isActive !== false &&
      b.bannerType === 'subcategory' &&
      (
        (b.subcategoryId && String(b.subcategoryId).trim().toLowerCase() === norm) ||
        (b.subcategoryName && String(b.subcategoryName).trim().toLowerCase() === norm) ||
        (b.destinationId && String(b.destinationId).trim().toLowerCase() === norm)
      )
    ) || null;
  }, [allBanners]);

  const bannersByLayer = useMemo(() => {
    const source = (allBanners && allBanners.length > 0) ? allBanners : (homeBanners || []);
    return groupBannersByLayer(source, userProfile?.role || 'general');
  }, [allBanners, homeBanners, userProfile?.role]);

  const activeBanners = useMemo(() => {
    return bannersByLayer.hero || [];
  }, [bannersByLayer]);

  const activeBogoOffers = useMemo(() => {
    const source = (allBanners && allBanners.length > 0) ? allBanners : (homeBanners || []);
    return extractActiveBogoOffers(source, userProfile?.role || 'general');
  }, [allBanners, homeBanners, userProfile?.role]);

  const bogoDiscountSummary = useMemo(() => {
    return calculateBogoCartSavings(cart, activeBogoOffers);
  }, [cart, activeBogoOffers]);
  const [homeSectionVisibility, setHomeSectionVisibility] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('salbeau_home_section_visibility');
        if (saved) return { ...DEFAULT_HOME_SECTIONS, ...JSON.parse(saved) };
      }
    } catch (e) { }
    return DEFAULT_HOME_SECTIONS;
  });
  const [searchFilterMode, setSearchFilterMode] = useState(null);
  const [allCategoryImage, setAllCategoryImage] = useState(() => getCachedData('salbeau_all_category_image', ''));
  const [recommendationConfig, setRecommendationConfig] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('salbeau_recommendation_config');
        if (saved) return { ...DEFAULT_RECOMMENDATION_CONFIG, ...JSON.parse(saved) };
      }
    } catch (e) { }
    return DEFAULT_RECOMMENDATION_CONFIG;
  });
  const [userProfile, setUserProfile] = useState(() => {
    return initialSession?.profile || EMPTY_USER_PROFILE;
  });

  const [userVerificationRecord, setUserVerificationRecord] = useState(null);
  const [isVerificationSubmitting, setIsVerificationSubmitting] = useState(false);

  // Dedicated Staff / Delivery Partner State
  const [staffProfile, setStaffProfile] = useState(null);

  const [addresses, setAddresses] = useState(() => {
    return initialSession?.addresses || [];
  });

  const [isRestoringSession, setIsRestoringSession] = useState(() => {
    const session = getInitialAuthSession();
    return !session;
  });

  // Restore authenticated session from persistent storage on startup
  // Strict rule: once any user logs into the app, they remain logged in indefinitely until explicit logout
  useEffect(() => {
    let isMounted = true;
    // Keep splash fast (<= 1.0s) while still resolving auth session cleanly
    const splashCapTimer = setTimeout(() => {
      if (isMounted) {
        if (currentScreenRef.current === 'splash') {
          const fallbackSess = getInitialAuthSession();
          _setCurrentScreen(fallbackSess?.phone ? 'home' : 'login');
        }
        setIsRestoringSession(false);
      }
    }, 1000);

    const restoreSession = async () => {
      try {
        const sessionKeys = [
          AUTH_SESSION_KEY,
          'salbeau_user_profile',
          'salbeau_staff_session',
          'salbeau_last_screen',
          'salbeau_nav_history',
        ];
        const cacheKeys = [
          'salbeau_cache_products',
          'salbeau_cache_categories',
          'salbeau_cache_brands',
          'salbeau_cache_subcategories',
          'salbeau_home_banners',
          'salbeau_central_banners',
        ];

        const readKeys = (keys) => (
          typeof storage.multiGet === 'function'
            ? storage.multiGet(keys)
            : Promise.all(keys.map(k => storage.getItem(k))).then(vals =>
                Object.fromEntries(keys.map((k, i) => [k, vals[i]]))
              )
        );

        // Phase 1: Read tiny sessionKeys FIRST so AsyncStorage SQLite queue is never blocked by large catalog caches
        const sessionMap = await Promise.race([
          readKeys(sessionKeys),
          new Promise(resolve => setTimeout(() => resolve({}), 800))
        ]);

        // Phase 1b: Fast 150ms cache peek so Home renders cached items if ready without holding Splash
        const cachePromise = readKeys(cacheKeys).catch(() => ({}));
        const fastCacheMap = await Promise.race([
          cachePromise,
          new Promise(resolve => setTimeout(() => resolve(null), 150))
        ]);
        const savedAuth = sessionMap[AUTH_SESSION_KEY] || null;
        const savedProfile = sessionMap['salbeau_user_profile'] || null;
        const savedStaff = sessionMap['salbeau_staff_session'] || null;
        const savedLastScreen = sessionMap['salbeau_last_screen'] || null;
        const savedNavHistory = sessionMap['salbeau_nav_history'] || null;

        const RESTORABLE_CUSTOMER_SCREENS = new Set([
          'home', 'category', 'search', 'wishlist', 'orders', 'profile',
          'cart', 'checkout', 'bogo_offers', 'b2b_verification', 'verification_status'
        ]);
        const resolveRestoredCustomerScreen = () => {
          if (savedLastScreen && RESTORABLE_CUSTOMER_SCREENS.has(savedLastScreen)) {
            return savedLastScreen;
          }
          return 'home';
        };
        const resolveRestoredNavHistory = (targetScreen) => {
          if (savedNavHistory) {
            try {
              const parsedHist = JSON.parse(savedNavHistory);
              if (Array.isArray(parsedHist) && parsedHist.length > 0) {
                const validHist = parsedHist.filter(s => typeof s === 'string' && RESTORABLE_CUSTOMER_SCREENS.has(s));
                if (validHist.length > 0) return validHist;
              }
            } catch (_) {}
          }
          return targetScreen === 'home' ? ['home'] : ['home', targetScreen];
        };

        if (isMounted) {
          let restored = false;

          // 1. Check Delivery Rider / Staff session first
          if (savedStaff) {
            try {
              const parsedStaff = JSON.parse(savedStaff);
              if (parsedStaff && (parsedStaff.id || parsedStaff.email || parsedStaff.employeeCode || parsedStaff.employee_code)) {
                _setCurrentScreen('delivery_dashboard');
                setNavigationHistory(['delivery_dashboard']);
                restored = true;
              }
            } catch (_) { }
          }

          // 2. Check Customer Auth Session
          if (!restored && savedAuth) {
            try {
              const parsed = JSON.parse(savedAuth);
              const phone = parsed?.phone || parsed?.profile?.phone;
              if (parsed && phone) {
                const profileObj = parsed.profile || parsed;
                const fullProfile = {
                  ...profileObj,
                  isProfileComplete: true
                };
                setUserProfile(fullProfile);
                if (parsed.role || profileObj.role) setUserRole(parsed.role || profileObj.role);
                if (parsed.addresses && Array.isArray(parsed.addresses)) setAddresses(parsed.addresses);
                const targetScr = resolveRestoredCustomerScreen();
                _setCurrentScreen(targetScr);
                setNavigationHistory(resolveRestoredNavHistory(targetScr));
                restored = true;
              }
            } catch (_) { }
          }

          // 3. Fallback to saved user profile
          if (!restored && savedProfile) {
            try {
              const parsedProf = JSON.parse(savedProfile);
              if (parsedProf && parsedProf.phone) {
                const fullProfile = {
                  ...parsedProf,
                  isProfileComplete: true
                };
                setUserProfile(fullProfile);
                if (parsedProf.role) setUserRole(parsedProf.role);
                const targetScr = resolveRestoredCustomerScreen();
                _setCurrentScreen(targetScr);
                setNavigationHistory(resolveRestoredNavHistory(targetScr));
                restored = true;
              }
            } catch (_) { }
          }

          if (!restored) {
            _setCurrentScreen('login');
            setNavigationHistory(['login']);
          }
          // Hydrate cached products/categories/brands/banners BEFORE exiting splash if available within 500ms
          if (fastCacheMap) {
            try {
              if (fastCacheMap['salbeau_cache_products']) {
                const parsedProds = JSON.parse(fastCacheMap['salbeau_cache_products']);
                if (Array.isArray(parsedProds) && parsedProds.length > 0) {
                  setProducts(prev => (prev.length === 0 ? parsedProds : prev));
                  setIsCatalogLoading(false);
                }
              }
              if (fastCacheMap['salbeau_cache_categories']) {
                const parsedCats = JSON.parse(fastCacheMap['salbeau_cache_categories']);
                if (Array.isArray(parsedCats) && parsedCats.length > 0) setRawCategories(parsedCats);
              }
              if (fastCacheMap['salbeau_cache_brands']) {
                const parsedBrands = JSON.parse(fastCacheMap['salbeau_cache_brands']);
                if (Array.isArray(parsedBrands) && parsedBrands.length > 0) setBrands(prev => (prev.length === 0 ? parsedBrands : prev));
              }
              if (fastCacheMap['salbeau_home_banners']) {
                const parsedHome = JSON.parse(fastCacheMap['salbeau_home_banners']);
                if (Array.isArray(parsedHome) && parsedHome.length > 0) {
                  const clean = parsedHome.filter(b => b && b.id !== 'banner_1' && b.title !== 'Glow Your Own Way');
                  if (clean.length > 0) setHomeBanners(prev => (prev.length === 0 || prev === DEFAULT_HOME_BANNERS ? clean : prev));
                }
              }
            } catch (_) { }
          }

          setIsRestoringSession(false);
        }

        // Phase 2: Complete any remaining cache hydration & image prefetch if fastCacheMap timed out at 500ms
        const cacheMap = fastCacheMap || await cachePromise;
        if (isMounted && cacheMap) {
          const savedProds = cacheMap['salbeau_cache_products'] || null;
          const savedCats = cacheMap['salbeau_cache_categories'] || null;
          const savedBrands = cacheMap['salbeau_cache_brands'] || null;
          const savedSubs = cacheMap['salbeau_cache_subcategories'] || null;
          const savedHomeBanners = cacheMap['salbeau_home_banners'] || null;
          const savedCentralBanners = cacheMap['salbeau_central_banners'] || null;

          if (savedCentralBanners) {
            try {
              const parsedCentral = JSON.parse(savedCentralBanners);
              if (Array.isArray(parsedCentral) && parsedCentral.length > 0) {
                const clean = parsedCentral.filter(b => b && b.id !== 'banner_1' && b.title !== 'Glow Your Own Way');
                if (clean.length > 0) {
                  setAllBanners(prev => (prev.length === 0 ? clean : prev));
                  prefetchImageUrls(clean.flatMap(b => [b.mobileImageUrl, b.imageUrl, b.image]).filter(Boolean), 30);
                }
              }
            } catch (_) { }
          }
          if (savedHomeBanners) {
            try {
              const parsedHome = JSON.parse(savedHomeBanners);
              if (Array.isArray(parsedHome) && parsedHome.length > 0) {
                const clean = parsedHome.filter(b => b && b.id !== 'banner_1' && b.title !== 'Glow Your Own Way');
                if (clean.length > 0) {
                  setHomeBanners(prev => (prev.length === 0 || prev === DEFAULT_HOME_BANNERS ? clean : prev));
                  prefetchImageUrls(clean.flatMap(b => [b.mobileImageUrl, b.imageUrl, b.image]).filter(Boolean), 30);
                }
              }
            } catch (_) { }
          }
          if (savedProds) {
            try {
              const parsedProds = JSON.parse(savedProds);
              if (Array.isArray(parsedProds) && parsedProds.length > 0) {
                setProducts(prev => (prev.length === 0 ? parsedProds : prev));
                setIsCatalogLoading(false);
                prefetchImageUrls(parsedProds.slice(0, 20).map(p => p?.image).filter(Boolean), 20);
              }
            } catch (_) { }
          }
          if (savedCats) {
            try {
              const parsedCats = JSON.parse(savedCats);
              if (Array.isArray(parsedCats) && parsedCats.length > 0) {
                setRawCategories(parsedCats);
                prefetchImageUrls(parsedCats.slice(0, 15).map(c => c?.image || c?.icon).filter(Boolean), 15);
              }
            } catch (_) { }
          }
          if (savedBrands) {
            try {
              const parsedBrands = JSON.parse(savedBrands);
              if (Array.isArray(parsedBrands) && parsedBrands.length > 0) {
                setBrands(prev => (prev.length === 0 ? parsedBrands : prev));
                prefetchImageUrls(parsedBrands.slice(0, 20).map(b => b?.logo).filter(Boolean), 20);
              }
            } catch (_) { }
          }
          if (savedSubs) {
            try {
              const parsedSubs = JSON.parse(savedSubs);
              if (Array.isArray(parsedSubs) && parsedSubs.length > 0) {
                setSubcategories(prev => (prev.length === 0 ? parsedSubs : prev));
              }
            } catch (_) { }
          }
        }
      } catch (e) {
        console.warn('Failed to restore auth session:', e);
      } finally {
        clearTimeout(splashCapTimer);
        if (isMounted) {
          setIsRestoringSession(false);
        }
      }
    };
    restoreSession();
    return () => {
      isMounted = false;
      clearTimeout(splashCapTimer);
    };
  }, []);

  // Persist last visited restorable screen & navigation stack for force-close/relaunch restoration
  useEffect(() => {
    const restorable = new Set([
      'home', 'category', 'search', 'wishlist', 'orders', 'profile',
      'cart', 'checkout', 'bogo_offers', 'b2b_verification', 'verification_status'
    ]);
    if (!currentScreen || !restorable.has(currentScreen)) return;
    const t = setTimeout(() => {
      storage.setItem('salbeau_last_screen', currentScreen).catch(() => {});
      if (Array.isArray(navigationHistory) && navigationHistory.length > 0) {
        storage.setItem('salbeau_nav_history', JSON.stringify(navigationHistory)).catch(() => {});
      }
    }, 250);
    return () => clearTimeout(t);
  }, [currentScreen, navigationHistory]);

  // Manage background/foreground transitions: keep authenticated user locked on their screen
  const appStateRef = useRef(AppState.currentState);
  const lastForegroundFetchRef = useRef(0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', async nextAppState => {
      if (
        appStateRef.current.match(/inactive|background/) &&
        nextAppState === 'active'
      ) {
        // Returned to foreground: ensure authenticated user never drops into onboarding/login/otp
        const isStaff = userRole === 'delivery_rider' || Boolean(staffProfile?.id || staffProfile?.email);
        if (isStaff) {
          setCurrentScreen(prev => (prev === 'onboarding' || prev === 'login' || prev === 'otp' || prev === 'staff_login' || prev === 'splash') ? 'delivery_dashboard' : prev);
          appStateRef.current = nextAppState;
          return;
        }

        const hasPhone = Boolean(userProfile?.phone);
        if (hasPhone) {
          setCurrentScreen(prev => (prev === 'onboarding' || prev === 'login' || prev === 'otp' || prev === 'splash') ? 'home' : prev);
          const now = Date.now();
          InteractionManager.runAfterInteractions(() => {
            if (productsRef.current.length === 0 || now - lastForegroundFetchRef.current > 60000) {
              lastForegroundFetchRef.current = now;
              fetchCatalog();
            }
            if (userProfile?.id && isB2BRole(userRole || userProfile?.role)) {
              loadUserB2BVerification(userProfile.id);
            }
          });
        } else {
          // Fallback check against storage in case app was resumed after low-memory state
          try {
            const raw = storage.getSync(AUTH_SESSION_KEY) || await storage.getItem(AUTH_SESSION_KEY);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (parsed?.phone) {
                setCurrentScreen(prev => (prev === 'onboarding' || prev === 'login' || prev === 'otp' || prev === 'splash') ? 'home' : prev);
              }
            }
          } catch (_) { }
        }
      }
      appStateRef.current = nextAppState;
    });
    return () => subscription.remove();
  }, [userProfile?.phone, userRole, staffProfile?.id, staffProfile?.email]);

  // Automatic Network Recovery: sync catalog & B2B verification in background when reconnecting from offline
  useEffect(() => {
    const unsubscribe = onNetworkRecovered(() => {
      InteractionManager.runAfterInteractions(() => {
        fetchCatalog(true);
        if (userProfile?.id && isB2BRole(userRole || userProfile?.role)) {
          loadUserB2BVerification(userProfile.id);
        }
      });
    });
    return unsubscribe;
  }, [userProfile?.id, userRole, userProfile?.role]);

  // Debounced session persist - 800ms prevents write storm on rapid renders
  useEffect(() => {
    if (!userProfile?.isProfileComplete || !userProfile?.phone) return;
    const _pt = setTimeout(() => {
      const cleanDigits = userProfile.phone.replace(/\D/g, '');
      const sessionData = {
        userId: userProfile.id || `u_${cleanDigits}`,
        phone: userProfile.phone,
        role: userRole || userProfile.role || 'general',
        isProfileComplete: true,
        profile: userProfile,
        addresses: addresses || [],
        token: `sess_${Date.now()}_${cleanDigits}`,
        authenticatedAt: new Date().toISOString()
      };
      storage.setItem(AUTH_SESSION_KEY, JSON.stringify(sessionData));
      storage.setItem('salbeau_user_profile', JSON.stringify(userProfile));
    }, 800);
    return () => clearTimeout(_pt);
  }, [userProfile, userRole, addresses]);

  const addAddress = (newAddr) => {
    const created = {
      id: 'addr_' + Date.now(),
      label: newAddr.label || 'Home',
      name: newAddr.name || userProfile?.name || '',
      phone: newAddr.phone || userProfile?.phone || '',
      houseNo: newAddr.houseNo || '',
      streetArea: newAddr.streetArea || '',
      landmark: newAddr.landmark || '',
      city: newAddr.city || '',
      state: newAddr.state || '',
      pincode: newAddr.pincode || '',
      country: newAddr.country || 'India',
      latitude: newAddr.latitude !== undefined && newAddr.latitude !== null && newAddr.latitude !== '' ? Number(newAddr.latitude) : null,
      longitude: newAddr.longitude !== undefined && newAddr.longitude !== null && newAddr.longitude !== '' ? Number(newAddr.longitude) : null,
      text: newAddr.text || '',
      isDefault: addresses.length === 0,
    };

    const normField = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const duplicateTarget = addresses.find((a) =>
      normField(a.houseNo) === normField(created.houseNo) &&
      normField(a.streetArea) === normField(created.streetArea) &&
      normField(a.pincode) === normField(created.pincode) &&
      normField(a.city) === normField(created.city) &&
      normField(a.state) === normField(created.state) &&
      String(a.phone || '').replace(/\D/g, '').slice(-10) === String(created.phone || '').replace(/\D/g, '').slice(-10)
    );

    if (duplicateTarget) {
      const updatedExisting = { ...duplicateTarget, ...created, id: duplicateTarget.id, isDefault: duplicateTarget.isDefault };
      setAddresses(prev => prev.map(a => a.id === duplicateTarget.id ? updatedExisting : a));
      if (updatedExisting.isDefault) {
        setUserProfile(prev => ({ ...prev, address: updatedExisting.text }));
      }
      return updatedExisting;
    }

    setAddresses(prev => [...prev, created]);
    setUserProfile(prev => ({ ...prev, address: created.text }));
    return created;
  };

  const updateAddress = (id, updatedFields) => {
    setAddresses(prev => {
      const next = prev.map(a => a.id === id ? { ...a, ...updatedFields, country: updatedFields.country || a.country || 'India' } : a);
      const target = next.find(a => a.id === id);
      if (target && (target.isDefault || next[0]?.id === id)) {
        setUserProfile(up => ({ ...up, address: target.text }));
      }
      return next;
    });
  };

  const deleteAddress = (id) => {
    setAddresses(prev => {
      const remaining = prev.filter(a => a.id !== id);
      if (remaining.length > 0 && !remaining.some(a => a.isDefault)) {
        remaining[0] = { ...remaining[0], isDefault: true };
      }
      const nextDefault = remaining.find(a => a.isDefault) || remaining[0] || null;
      setUserProfile(up => ({ ...up, address: nextDefault ? nextDefault.text : '' }));
      return remaining;
    });
  };

  const setDefaultAddress = (id) => {
    setAddresses(prev => {
      const next = prev.map(a => ({ ...a, isDefault: a.id === id }));
      const target = next.find(a => a.id === id);
      if (target) {
        setUserProfile(up => ({ ...up, address: target.text }));
      }
      return next;
    });
  };

  const userProfileRef = useRef(userProfile);
  useEffect(() => { userProfileRef.current = userProfile; }, [userProfile]);

  const userRoleRef = useRef(userRole);
  useEffect(() => { userRoleRef.current = userRole; }, [userRole]);
  const [brands, setBrands] = useState(() => getCachedData('salbeau_cache_brands', []));
  const [rawCategories, setRawCategories] = useState(() => {
    const cached = getCachedData('salbeau_cache_categories', null);
    if (Array.isArray(cached) && cached.length > 0) return cached;
    return (MAIN_CATEGORIES || []).map(mapCategoryFromDb);
  });
  const [subcategories, setSubcategories] = useState(() => {
    const cached = getCachedData('salbeau_cache_subcategories', null);
    if (Array.isArray(cached) && cached.length > 0) return cached;
    const seeded = [];
    (MAIN_CATEGORIES || []).forEach(cat => {
      if (Array.isArray(cat.subcategories)) {
        cat.subcategories.forEach(sub => {
          seeded.push({
            ...sub,
            categoryId: cat.id,
            categoryName: cat.name,
            enabled: sub.enabled !== false
          });
        });
      }
    });
    return seeded;
  });
  const [leafCategories, setLeafCategories] = useState(() => {
    const cached = getCachedData('salbeau_cache_leaf_categories', null);
    if (Array.isArray(cached) && cached.length > 0) return cached;
    const seeded = [];
    (MAIN_CATEGORIES || []).forEach(cat => {
      if (Array.isArray(cat.subcategories)) {
        cat.subcategories.forEach(sub => {
          if (Array.isArray(sub.leafCategories)) {
            sub.leafCategories.forEach(leaf => {
              seeded.push({
                ...leaf,
                subcategoryId: sub.id,
                subcategoryName: sub.name,
                categoryId: cat.id,
                categoryName: cat.name,
                enabled: leaf.enabled !== false
              });
            });
          }
        });
      }
    });
    return seeded;
  });
  const [pricingRules, setPricingRules] = useState(() => getCachedData('salbeau_pricing_rules', DEFAULT_PRICING_RULES));
  const categories = useMemo(() => {
    return (rawCategories || []).filter(c => c.enabled !== false);
  }, [rawCategories]);
  const [products, setProducts] = useState(() => getCachedData('salbeau_cache_products', []));
  const [isCatalogLoading, setIsCatalogLoading] = useState(() => {
    const cachedProds = getCachedData('salbeau_cache_products', []);
    const cachedCats = getCachedData('salbeau_cache_categories', []);
    return !(cachedProds && cachedProds.length > 0 && cachedCats && cachedCats.length > 0);
  });

  const productsRef = useRef(products);
  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  // Prefetch all banner images immediately whenever banners update
  useEffect(() => {
    const bannerUrls = [];
    if (Array.isArray(allBanners)) {
      for (const b of allBanners) {
        if (b?.mobileImageUrl) bannerUrls.push(b.mobileImageUrl);
        if (b?.imageUrl) bannerUrls.push(b.imageUrl);
        if (b?.image) bannerUrls.push(b.image);
      }
    }
    if (Array.isArray(homeBanners)) {
      for (const b of homeBanners) {
        if (b?.mobileImageUrl) bannerUrls.push(b.mobileImageUrl);
        if (b?.imageUrl) bannerUrls.push(b.imageUrl);
        if (b?.image) bannerUrls.push(b.image);
      }
    }
    if (bannerUrls.length > 0) {
      prefetchImageUrls(bannerUrls, 40);
    }
  }, [allBanners, homeBanners]);

  // Eagerly prefetch priority category and top product images after interactions settle
  useEffect(() => {
    const handle = InteractionManager.runAfterInteractions(() => {
      const urls = [];
      if (Array.isArray(categories)) {
        for (const c of categories.slice(0, 20)) {
          if (c?.image) urls.push(c.image);
          if (c?.iconUrl) urls.push(c.iconUrl);
        }
      }
      if (Array.isArray(products)) {
        for (const p of products.slice(0, 30)) {
          if (p?.image) urls.push(p.image);
          if (Array.isArray(p?.shades) && p.shades[0]?.image) {
            urls.push(p.shades[0].image);
          }
        }
      }
      if (urls.length > 0) {
        prefetchImageUrls(urls, 60);
      }
    });
    return () => handle?.cancel?.();
  }, [categories, products]);

  // Persist cart to storage (debounced so rapid +/- taps update UI instantaneously)
  useEffect(() => {
    const timer = setTimeout(() => {
      try { setCachedData('salbeau_cache_cart', cart); } catch (_) { }
    }, 250);
    return () => clearTimeout(timer);
  }, [cart]);

  const [selectedProduct, _setSelectedProduct] = useState(null);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState(() => {
    try {
      const saved = getCachedData('salbeau_cache_recently_viewed', []);
      return Array.isArray(saved) ? saved : [];
    } catch (_) {
      return [];
    }
  });

  const setSelectedProduct = useCallback((productOrUpdater) => {
    _setSelectedProduct(prev => {
      const next = typeof productOrUpdater === 'function' ? productOrUpdater(prev) : productOrUpdater;
      return next;
    });
  }, []);

  useEffect(() => {
    if (!selectedProduct) return;
    const rawId = selectedProduct.parentProduct?.id || selectedProduct.parentProductId || selectedProduct.id;
    if (!rawId) return;
    const cleanId = String(rawId).split('__')[0];
    setRecentlyViewedIds(ids => {
      const nextIds = [cleanId, ...ids.map(String).filter(id => id !== cleanId && id !== String(rawId))].slice(0, 12);
      try { setCachedData('salbeau_cache_recently_viewed', nextIds); } catch (_) { }
      return nextIds;
    });
  }, [selectedProduct]);
  const [selectedShade, setSelectedShade] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState(null);
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');

  const [cart, setCart] = useState(() => {
    try {
      const saved = getCachedData('salbeau_cache_cart', null);
      if (Array.isArray(saved) && saved.length > 0) return saved;
    } catch (_) { }
    return [];
  });

  // Reconcile cached cart items with live catalog whenever products finish loading/updating
  useEffect(() => {
    if (!Array.isArray(products) || products.length === 0) return;
    setCart(prev => {
      if (!Array.isArray(prev) || prev.length === 0) return prev;
      let changed = false;
      const next = prev
        .map(item => {
          const prodId = item.product?.id;
          if (!prodId) return item;
          const liveProduct = products.find(p => String(p.id) === String(prodId));
          if (!liveProduct) return item;
          if (!liveProduct.enabled || liveProduct.status === 'inactive' || liveProduct.status === 'draft') {
            changed = true;
            return null;
          }
          let nextShade = item.shade;
          if (item.shade && Array.isArray(liveProduct.shades) && liveProduct.shades.length > 0) {
            const matchedShade = liveProduct.shades.find(
              s => (s.id && item.shade.id && String(s.id) === String(item.shade.id)) ||
                (s.name && item.shade.name && s.name === item.shade.name)
            );
            if (matchedShade) {
              nextShade = matchedShade;
            }
          }
          let nextOption = item.purchaseOption;
          if (item.purchaseOption && Array.isArray(liveProduct.purchaseOptions)) {
            const matchedOpt = getVisiblePurchaseOptionsForUser(liveProduct, effectivePricingRole).find(
              o => o.id === item.purchaseOption.id ||
                (o.optionType === item.purchaseOption.optionType && o.optionName === item.purchaseOption.optionName)
            );
            if (matchedOpt) {
              nextOption = matchedOpt;
            }
          }
          if (
            item.product !== liveProduct ||
            nextShade !== item.shade ||
            nextOption !== item.purchaseOption
          ) {
            changed = true;
            return {
              ...item,
              product: liveProduct,
              shade: nextShade,
              purchaseOption: nextOption,
              optionPrice: nextOption?.effectivePrice ?? item.optionPrice ?? null
            };
          }
          return item;
        })
        .filter(Boolean);
      return changed ? next : prev;
    });
  }, [products, effectivePricingRole]);
  const [favorites, setFavorites] = useState([]);
  const [orders, setOrders] = useState(() => getCachedData('salbeau_cache_orders', []));
  const [consecutiveCancels, setConsecutiveCancels] = useState(0);
  const [showCancelWarningModal, setShowCancelWarningModal] = useState(false);
  const [pendingCancelOrderId, setPendingCancelOrderId] = useState(null);
  const [productSalesCounts, setProductSalesCounts] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [selectedOrderIdForDetails, setSelectedOrderIdForDetails] = useState(null);
  const [orderStatusNotification, setOrderStatusNotification] = useState(null);

  // Shade Selection Bottom Sheet Global State (Nykaa style)
  const [shadeSheetState, setShadeSheetState] = useState({
    isOpen: false,
    product: null,
    initialShade: null
  });

  const [lastSelectedShades, setLastSelectedShades] = useState({});

  const openShadeSheet = useCallback((product, initialShade = null) => {
    if (!product) return;
    const rememberedShade = initialShade || lastSelectedShades[product.id] || null;
    setShadeSheetState({
      isOpen: true,
      product,
      initialShade: rememberedShade
    });
  }, [lastSelectedShades]);

  const closeShadeSheet = useCallback(() => {
    setShadeSheetState(prev => ({
      ...prev,
      isOpen: false
    }));
  }, []);

  const rememberSelectedShade = useCallback((productId, shade) => {
    if (!productId || !shade) return;
    setLastSelectedShades(prev => ({
      ...prev,
      [productId]: shade
    }));
  }, []);

  const unreadNotificationsCount = useMemo(() => {
    return (notifications || []).filter(n => !n.is_read).length;
  }, [notifications]);

  // Parallel fetch critical catalog data with deduplication & SWR TTL caching
  const inFlightCatalogFetchRef = useRef(null);
  const inFlightStage2Ref = useRef(null);
  const lastCatalogSyncAtRef = useRef(0);

  const fetchCatalog = useCallback(async (force = false) => {
    if (inFlightCatalogFetchRef.current) {
      return inFlightCatalogFetchRef.current;
    }
    const now = Date.now();
    if (!force && productsRef.current.length > 0 && now - lastCatalogSyncAtRef.current < 5000) {
      return;
    }

    const fetchPromise = (async () => {
      try {
        if (IS_POSTGRES_API_MODE) {
          const pgCatalog = await apiRequest('/api/catalog?limit=100&page=1', { timeoutMs: 45000 });
          const effRole = getEffectivePricingRole(userProfileRef.current);
          const mappedProducts = (pgCatalog?.products || [])
            .map(mapProductFromDb)
            .filter(Boolean)
            .map(p => sanitizeProductPricingForRole(p, effRole));
          setProducts(mappedProducts);
          setCachedData('salbeau_cache_products', mappedProducts.slice(0, 100));
          if (Array.isArray(pgCatalog?.categories)) {
            const mappedCats = pgCatalog.categories.map(mapCategoryFromDb);
            mappedCats.sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
            setRawCategories(mappedCats);
            setCachedData('salbeau_cache_categories', mappedCats);
          }
          if (Array.isArray(pgCatalog?.subcategories)) {
            const mappedSubs = pgCatalog.subcategories.map(s => ({
              id: s.id,
              categoryId: s.category_id || s.categoryId,
              category_id: s.category_id || s.categoryId,
              name: s.name,
              slug: s.slug || '',
              image: s.image || '',
              sort_order: Number(s.sort_order || 1),
              enabled: s.enabled !== false && s.enabled !== 'false' && s.enabled !== 0,
              leafCategories: []
            }));
            mappedSubs.sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
            setSubcategories(mappedSubs);
            setCachedData('salbeau_cache_subcategories', mappedSubs);
          }
          if (Array.isArray(pgCatalog?.brands)) {
            const mappedBrands = pgCatalog.brands.map(b => ({
              ...b,
              is_top_brand: Boolean(b.is_top_brand || b.isTopBrand),
              top_brand_order: Number(b.top_brand_order ?? b.topBrandOrder ?? 0),
              categories: Array.isArray(b.categories) ? b.categories : (b.category ? [b.category] : []),
              subcategories: Array.isArray(b.subcategories) ? b.subcategories : []
            }));
            setBrands(mappedBrands);
            setCachedData('salbeau_cache_brands', mappedBrands);
          }
          if (Array.isArray(pgCatalog?.banners)) {
            setAllBanners(pgCatalog.banners);
            setHomeBanners(pgCatalog.banners.filter(b => b.layer === 'hero'));
          }
          if (pgCatalog?.storeSettings && typeof pgCatalog.storeSettings === 'object') {
            setStoreSettings(prev => {
              const merged = { ...prev, ...pgCatalog.storeSettings };
              setCachedData('salbeau_store_settings_cache', merged);
              return merged;
            });
          }
          lastCatalogSyncAtRef.current = Date.now();
          setIsCatalogLoading(false);

          // Fetch remaining catalog pages in the background if total > 100
          const totalCount = Number(pgCatalog?.pagination?.total || 0);
          if (totalCount > mappedProducts.length) {
            (async () => {
              try {
                let allRows = [...mappedProducts];
                let pageNum = 2;
                while (allRows.length < totalCount && pageNum <= 10) {
                  const nextPage = await apiRequest(`/api/catalog?limit=100&page=${pageNum}`, { timeoutMs: 45000 });
                  const nextMapped = (nextPage?.products || [])
                    .map(mapProductFromDb)
                    .filter(Boolean)
                    .map(p => sanitizeProductPricingForRole(p, effRole));
                  if (nextMapped.length === 0) break;
                  const seenIds = new Set(allRows.map(p => p.id));
                  for (const item of nextMapped) {
                    if (!seenIds.has(item.id)) allRows.push(item);
                  }
                  pageNum += 1;
                }
                setProducts(allRows);
              } catch (_) { }
            })();
          }
          return;
        }

        // Fetch Store Settings from brands table (low-latency sync; app_home_banners loads in Stage 1 brandConfigsRes without duplicate query)
        fetchStoreSettings();

        // Check cached sales counts with a 15-minute TTL to prevent high-frequency orders table thrashing under 10,000 CCU
        let cachedSales = null;
        try {
          const raw = storage.getSync('salbeau_sales_counts_cache');
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.ts && (Date.now() - parsed.ts < 15 * 60 * 1000) && parsed.data) {
              cachedSales = parsed.data;
            }
          }
        } catch (_) { }

        // Fetch order sales count in the background without blocking catalog rendering
        if (!cachedSales) {
          supabase
            .from('orders')
            .select('id, items, status')
            .order('date', { ascending: false })
            .limit(200)
            .then(storeOrdersRes => {
              if (storeOrdersRes?.data) {
                const salesMap = {};
                for (const o of storeOrdersRes.data) {
                  const st = (o.status || '').toLowerCase();
                  if (['delivered', 'completed', 'placed', 'processing', 'confirmed', 'packing', 'ready_to_dispatch', 'out_for_delivery'].includes(st)) {
                    for (const item of (o.items || [])) {
                      const pid = item.product?.id || item.productId || item.id;
                      if (pid) {
                        salesMap[pid] = (salesMap[pid] || 0) + (Number(item.quantity) || 1);
                      }
                    }
                  }
                }
                setProductSalesCounts(salesMap);
                try {
                  storage.setItem('salbeau_sales_counts_cache', JSON.stringify({ ts: Date.now(), data: salesMap }));
                } catch (_) { }
              }
            })
            .catch(() => { });
        } else {
          setProductSalesCounts(cachedSales);
        }

        // Adaptive per-query timeout based on active network tier (2G=25s, 3G=18s, 4G=12s, 5G/Wi-Fi=10s)
        const activeNetProfile = getActiveNetworkProfile();
        const adaptiveTimeoutMs = activeNetProfile?.timeoutMs || 12000;
        const withQueryTimeout = (promise, ms = adaptiveTimeoutMs) => {
          let timerId;
          const timeout = new Promise((resolve) => {
            timerId = setTimeout(() => resolve({ data: null, error: { message: 'Query timeout' } }), ms);
          });
          return Promise.race([
            Promise.resolve(promise).then(res => { clearTimeout(timerId); return res; }).catch(err => { clearTimeout(timerId); return { data: null, error: err }; }),
            timeout
          ]);
        };

        const [brandsRes, brandConfigsRes, productsRes, categoriesRes, branchesRes] = await Promise.all([
          withQueryTimeout(supabase.from('brands').select('id, name, enabled, category, sort_order').not('id', 'like', 'app_%').not('id', 'like', 'salbeau_%')),
          withQueryTimeout(supabase.from('brands').select('id, logo, name').in('id', [
            'app_pricing_discount_config',
            'app_home_section_visibility',
            'app_central_banners_master',
            'app_home_banners',
            'app_all_category_image',
            'app_recommendation_config',
            'salbeau_store_settings'
          ])),
          withQueryTimeout(
            supabase.from('products').select('*').order('created_at', { ascending: false }).range(0, 29)
          ),
          withQueryTimeout(supabase.from('categories').select('id, name, icon, image, color, sort_order, enabled').order('sort_order', { ascending: true })),
          withQueryTimeout(supabase.from('branches').select('id, name, latitude, longitude, is_active').eq('is_active', true))
        ]);
        const subcategoriesRes = { data: [] };

        if (branchesRes?.data && Array.isArray(branchesRes.data) && branchesRes.data.length > 0) {
          setBranches(branchesRes.data);
          setCachedData('salbeau_cache_branches', branchesRes.data);
        }

        let hierarchyCategories = [];
        let parsedHier = null;

        const configsData = Array.isArray(brandConfigsRes?.data) ? brandConfigsRes.data : [];

        if (configsData.length > 0) {
          // Pricing Rules (global role discounts & quantity tiers)
          const pricingRow = configsData.find(b => b.id === 'app_pricing_discount_config');
          if (pricingRow && pricingRow.logo) {
            try {
              const parsedPricing = JSON.parse(pricingRow.logo);
              if (parsedPricing && typeof parsedPricing === 'object') {
                setPricingRules(parsedPricing);
                setCachedData('salbeau_pricing_rules', parsedPricing);
              }
            } catch (e) { }
          }

          const visibilityRow = configsData.find(b => b.id === 'app_home_section_visibility');
          if (visibilityRow && visibilityRow.logo) {
            try {
              const parsedVisibility = JSON.parse(visibilityRow.logo);
              if (parsedVisibility && typeof parsedVisibility === 'object') {
                setHomeSectionVisibility(prev => ({ ...prev, ...parsedVisibility }));
                setCachedData('salbeau_home_section_visibility', parsedVisibility);
              }
            } catch (e) { }
          }

          const recRow = configsData.find(b => b.id === 'app_recommendation_config');
          if (recRow && recRow.logo) {
            try {
              const parsedRec = JSON.parse(recRow.logo);
              if (parsedRec && typeof parsedRec === 'object') {
                setRecommendationConfig(prev => ({ ...prev, ...parsedRec }));
                setCachedData('salbeau_recommendation_config', parsedRec);
              }
            } catch (e) { }
          }

          const centralRow = configsData.find(b => b.id === 'app_central_banners_master');
          const allCatImgRow = configsData.find(b => b.id === 'app_all_category_image');
          if (allCatImgRow) {
            const imgVal = String(allCatImgRow.logo || '');
            setAllCategoryImage(imgVal);
            setCachedData('salbeau_all_category_image', imgVal);
          }
          let loadedCentral = false;
          if (centralRow && centralRow.logo) {
            try {
              const parsedCentral = JSON.parse(centralRow.logo);
              if (Array.isArray(parsedCentral)) {
                loadedCentral = true;
                setAllBanners(parsedCentral);
                setCachedData('salbeau_central_banners', parsedCentral);
                setHomeBanners(parsedCentral);
                setCachedData('salbeau_home_banners', parsedCentral);
              }
            } catch (e) { }
          }

          if (!loadedCentral) {
            const bannersRow = configsData.find(b => b.id === 'app_home_banners');
            if (bannersRow && bannersRow.logo) {
              try {
                const parsedBanners = JSON.parse(bannersRow.logo);
                if (Array.isArray(parsedBanners)) {
                  setHomeBanners(parsedBanners);
                  setCachedData('salbeau_home_banners', parsedBanners);
                }
              } catch (e) { }
            }
          }
        }

        if (brandsRes?.data && Array.isArray(brandsRes.data) && brandsRes.data.length > 0) {
          const rawBrandsList = brandsRes.data;
          const mappedBrands = rawBrandsList
            .filter(b => {
              const idStr = String(b.id || '');
              return !idStr.startsWith('app_') && !idStr.startsWith('salbeau_') && b.category !== 'SystemConfig' && b.category !== 'System Config';
            })
            .map(b => ({
              id: b.id,
              name: b.name,
              category: b.category || '',
              categories: b.category ? [b.category] : [],
              enabled: b.enabled !== false && b.enabled !== 'false' && b.enabled !== 0 && b.status !== 'hidden' && b.status !== 'disabled',
              logo: b.logo,
              sort_order: Number(b.sort_order ?? b.sortOrder ?? 99999),
              is_top_brand: Boolean(b.is_top_brand || b.isTopBrand),
              top_brand_order: Number(b.top_brand_order ?? b.topBrandOrder ?? 0)
            }))
            .sort((a, b) => ((Number(a.sort_order) || 99999) - (Number(b.sort_order) || 99999)) || (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base', numeric: true }));

          setBrands(mappedBrands);
          setCachedData('salbeau_cache_brands', mappedBrands);
        }

        if (configsData.length > 0) {
          // Live Category & Subcategory Master Hierarchy Sync
          const hierRow = configsData.find(b => b.id === 'salbeau_category_subcategory_hierarchy');
          if (hierRow && hierRow.logo) {
            try {
              parsedHier = JSON.parse(hierRow.logo);
              if (parsedHier) {
                setLiveCategoryHierarchy(parsedHier);
                if (Array.isArray(parsedHier.categories)) {
                  hierarchyCategories = parsedHier.categories.map(mapCategoryFromDb);
                }
                if (Array.isArray(parsedHier.subcategories)) {
                  setSubcategories(parsedHier.subcategories);
                  setCachedData('salbeau_cache_subcategories', parsedHier.subcategories);
                }
                if (Array.isArray(parsedHier.leafCategories)) {
                  setLeafCategories(parsedHier.leafCategories);
                  setCachedData('salbeau_cache_leaf_categories', parsedHier.leafCategories);
                }
              }
            } catch (e) { }
          }

          // Merge subcategories from subcategories table if present
          if (subcategoriesRes && subcategoriesRes.data && subcategoriesRes.data.length > 0) {
            const dbSubs = subcategoriesRes.data.map(s => ({
              id: s.id,
              categoryId: s.category_id || s.categoryId,
              name: s.name,
              image: s.image,
              tagline: s.tagline || '',
              sort_order: Number(s.sort_order || 1),
              enabled: s.enabled !== false && s.enabled !== 'false' && s.enabled !== 0,
              leafCategories: []
            }));

            const hierSubs = (parsedHier && Array.isArray(parsedHier.subcategories)) ? parsedHier.subcategories : [];
            const hierLeaves = (parsedHier && Array.isArray(parsedHier.leafCategories)) ? parsedHier.leafCategories : [];
            const mergedSubs = dbSubs.map(ds => {
              const hSub = hierSubs.find(hs => hs.id === ds.id || (hs.name && ds.name && hs.name.toLowerCase() === ds.name.toLowerCase()));
              let leaves = (hSub && Array.isArray(hSub.leafCategories) && hSub.leafCategories.length > 0) ? hSub.leafCategories : [];
              if (leaves.length === 0 && hierLeaves.length > 0) {
                const dsId = (ds.id || '').toLowerCase();
                const dsName = (ds.name || '').toLowerCase();
                leaves = hierLeaves.filter(l => {
                  const lSubId = (l.subcategoryId || l.subcategory_id || '').toLowerCase();
                  const lSubName = (l.subcategoryName || l.subcategory_name || '').toLowerCase();
                  return (dsId && lSubId === dsId) || (dsName && (lSubName === dsName || lSubId === dsName));
                });
              }
              return {
                ...ds,
                image: ds.image || hSub?.image || '',
                leafCategories: leaves
              };
            });
            mergedSubs.sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
            setSubcategories(mergedSubs);
            setCachedData('salbeau_cache_subcategories', mergedSubs);
          }

          const catConfigRow = configsData.find(b => b.id === 'app_category_order_config');
          if (catConfigRow && catConfigRow.logo && (!categoriesRes.data || categoriesRes.data.length === 0)) {
            try {
              const parsedCatList = JSON.parse(catConfigRow.logo);
              if (Array.isArray(parsedCatList) && parsedCatList.length > 0) {
                hierarchyCategories = parsedCatList.map(mapCategoryFromDb);
              }
            } catch (e) { }
          }
        }

        // Merge categories from DB table (Ground Truth) and hierarchy config
        let dbCats = (categoriesRes && categoriesRes.data && categoriesRes.data.length > 0) ? categoriesRes.data.map(mapCategoryFromDb) : [];
        let finalCategories = [];

        if (dbCats.length > 0) {
          // Ground truth: Only active categories present in the database
          finalCategories = dbCats.map(dc => {
            const hMatch = hierarchyCategories.find(hc => hc.id === dc.id || (hc.name && dc.name && hc.name.toLowerCase() === dc.name.toLowerCase()));
            return {
              ...dc,
              image: dc.image || hMatch?.image || ''
            };
          });
        } else if (hierarchyCategories.length > 0) {
          finalCategories = hierarchyCategories;
        } else {
          finalCategories = (MAIN_CATEGORIES || []).map(mapCategoryFromDb);
        }

        finalCategories.sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
        setRawCategories(finalCategories);
        setCachedData('salbeau_cache_categories', finalCategories);

        let finalProductsRes = productsRes;
        if (!finalProductsRes || finalProductsRes.error || !Array.isArray(finalProductsRes.data)) {
          if (finalProductsRes?.error) {
            captureAppError({
              category: 'API_FAILURE',
              severity: ERROR_SEVERITY.MEDIUM,
              message: `Primary products query error (${finalProductsRes.error.message}), retrying fallback`,
              screen: 'home',
              module: 'AppContext',
              functionality: 'fetchCatalog'
            });
          }
          try {
            finalProductsRes = await withQueryTimeout(supabase.from('products').select('*'));
          } catch (_) { }
        }

        if (finalProductsRes && Array.isArray(finalProductsRes.data) && !finalProductsRes.error) {
          const effRoleForSanitize = getEffectivePricingRole(userProfileRef.current);
          const mappedProducts = finalProductsRes.data
            .map(mapProductFromDb)
            .filter(Boolean)
            .map(p => sanitizeProductPricingForRole(p, effRoleForSanitize));
          mappedProducts.sort((a, b) => (Number(a.sort_order ?? a.display_order ?? a.priority) || 99999) - (Number(b.sort_order ?? b.display_order ?? b.priority) || 99999));
          // Merge with existing cached products so items never vanish/flicker before Stage 2 finishes
          setProducts(prev => {
            if (!Array.isArray(prev) || prev.length === 0) return mappedProducts;
            const freshIds = new Set(mappedProducts.map(p => String(p.id)));
            const merged = [...mappedProducts, ...prev.filter(p => !freshIds.has(String(p.id)))];
            merged.sort((a, b) => (Number(a.sort_order ?? a.display_order ?? a.priority) || 99999) - (Number(b.sort_order ?? b.display_order ?? a.priority) || 99999));
            return merged;
          });

          // Slim cache payload (cap at 100 items & drop heavy unused blobs) so AsyncStorage stays fast
          const slimCache = mappedProducts.slice(0, 100).map(({ additionalInfo, specifications, ingredients, ...rest }) => rest);
          setCachedData('salbeau_cache_products', slimCache);

          // Stage 2: Load remaining catalog pages, subcategories, and heavy hierarchy config in background without blocking Home (<1s)
          if (!inFlightStage2Ref.current) {
            inFlightStage2Ref.current = Promise.all([
              finalProductsRes.data.length >= 30
                ? withQueryTimeout(supabase.from('products').select('*').order('created_at', { ascending: false }).range(30, 999), 20000)
                : Promise.resolve({ data: [] }),
              withQueryTimeout(supabase.from('subcategories').select('*').order('sort_order', { ascending: true }), 12000),
              withQueryTimeout(supabase.from('brands').select('id, logo').in('id', ['salbeau_category_subcategory_hierarchy', 'app_recommendation_config']), 12000)
            ]).then(([moreRes, bgSubsRes, bgHierRes]) => {
              if (moreRes?.data && Array.isArray(moreRes.data) && moreRes.data.length > 0 && !moreRes.error) {
                const roleNow = getEffectivePricingRole(userProfileRef.current);
                const moreMapped = moreRes.data
                  .map(mapProductFromDb)
                  .filter(Boolean)
                  .map(p => sanitizeProductPricingForRole(p, roleNow));
                setProducts(prev => {
                  const byId = new Map();
                  for (const item of prev) {
                    if (item?.id) byId.set(String(item.id), item);
                  }
                  for (const item of moreMapped) {
                    if (item?.id) byId.set(String(item.id), item);
                  }
                  const merged = Array.from(byId.values());
                  merged.sort((a, b) => (Number(a.sort_order ?? a.display_order ?? a.priority) || 99999) - (Number(b.sort_order ?? b.display_order ?? b.priority) || 99999));
                  return merged;
                });
              }

              const bgConfigs = Array.isArray(bgHierRes?.data) ? bgHierRes.data : [];
              const bgRecRow = bgConfigs.find(b => b.id === 'app_recommendation_config');
              if (bgRecRow?.logo) {
                try {
                  const parsedRec = JSON.parse(bgRecRow.logo);
                  if (parsedRec && typeof parsedRec === 'object') {
                    setRecommendationConfig(parsedRec);
                    setCachedData('salbeau_recommendation_config', parsedRec);
                  }
                } catch (_) { }
              }

              let bgParsedHier = null;
              const bgHierRow = bgConfigs.find(b => b.id === 'salbeau_category_subcategory_hierarchy');
              if (bgHierRow?.logo) {
                try {
                  const parsed = JSON.parse(bgHierRow.logo);
                  if (parsed && typeof parsed === 'object') {
                    bgParsedHier = parsed;
                    if (typeof setLiveCategoryHierarchy === 'function') setLiveCategoryHierarchy(parsed);
                    if (Array.isArray(parsed.leafCategories) && parsed.leafCategories.length > 0) {
                      setLeafCategories(parsed.leafCategories);
                      setCachedData('salbeau_cache_leaf_categories', parsed.leafCategories);
                    }
                  }
                } catch (_) { }
              }

              if (bgSubsRes?.data && Array.isArray(bgSubsRes.data) && bgSubsRes.data.length > 0) {
                const dbSubs = bgSubsRes.data.map(s => ({
                  id: s.id,
                  name: s.name || '',
                  categoryId: s.category_id || '',
                  image: s.image || '',
                  tagline: s.tagline || '',
                  sort_order: Number(s.sort_order || 1),
                  enabled: s.enabled !== false && s.enabled !== 'false' && s.enabled !== 0,
                  leafCategories: []
                }));
                const hierSubs = (bgParsedHier && Array.isArray(bgParsedHier.subcategories)) ? bgParsedHier.subcategories : [];
                const hierLeaves = (bgParsedHier && Array.isArray(bgParsedHier.leafCategories)) ? bgParsedHier.leafCategories : [];
                const mergedSubs = dbSubs.map(ds => {
                  const hSub = hierSubs.find(hs => hs.id === ds.id || (hs.name && ds.name && hs.name.toLowerCase() === ds.name.toLowerCase()));
                  let leaves = (hSub && Array.isArray(hSub.leafCategories) && hSub.leafCategories.length > 0) ? hSub.leafCategories : [];
                  if (leaves.length === 0 && hierLeaves.length > 0) {
                    const dsId = (ds.id || '').toLowerCase();
                    const dsName = (ds.name || '').toLowerCase();
                    leaves = hierLeaves.filter(l => {
                      const lSubId = (l.subcategoryId || l.subcategory_id || '').toLowerCase();
                      const lSubName = (l.subcategoryName || l.subcategory_name || '').toLowerCase();
                      return (dsId && lSubId === dsId) || (dsName && (lSubName === dsName || lSubId === dsName));
                    });
                  }
                  return { ...ds, image: ds.image || hSub?.image || '', leafCategories: leaves };
                });
                mergedSubs.sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
                setSubcategories(mergedSubs);
                setCachedData('salbeau_cache_subcategories', mergedSubs);
              }
            }).catch(() => { }).finally(() => {
              inFlightStage2Ref.current = null;
            });
          }
          lastCatalogSyncAtRef.current = Date.now();
        } else {
          // Preserve existing or cached products if background refresh failed or timed out
          setProducts(prev => {
            if (prev && prev.length > 0) return prev;
            const cachedProds = getCachedData('salbeau_cache_products', []);
            return Array.isArray(cachedProds) ? cachedProds : [];
          });
        }
        setIsCatalogLoading(false);
      } catch (err) {
        captureAppError({
          category: 'API_FAILURE',
          severity: ERROR_SEVERITY.HIGH,
          message: err?.message || 'Catalog fetch failed',
          screen: 'home',
          module: 'AppContext',
          functionality: 'fetchCatalog',
          error: err
        });
        const isAbort = err?.name === 'AbortError' || /abort/i.test(String(err?.message || ''));
        console.warn(
          'PostgreSQL catalog fetch error:',
          isAbort ? `Request timed out / aborted reaching ${API_BASE_URL}/api/catalog` : (err.message || err)
        );
        // Resilient fallback: ensure cached catalog data is rendered so user never sees a blank screen
        try {
          const cachedProds = getCachedData('salbeau_cache_products', []);
          const cachedCats = getCachedData('salbeau_cache_categories', []);
          const cachedBrands = getCachedData('salbeau_cache_brands', []);
          if (cachedProds && cachedProds.length > 0) setProducts(cachedProds);
          if (cachedCats && cachedCats.length > 0) setRawCategories(cachedCats);
          if (cachedBrands && cachedBrands.length > 0) setBrands(cachedBrands);
        } catch (_) { }
        setIsCatalogLoading(false);
      } finally {
        inFlightCatalogFetchRef.current = null;
      }
    })();

    inFlightCatalogFetchRef.current = fetchPromise;
    return fetchPromise;
  }, []);

  // Real-Time Subscriptions: Single consolidated subscription channel
  useEffect(() => {
    fetchCatalog();

    let isCleaningUp = false;
    let reconnectTimer = null;

    // Use a unique channel topic per mount to prevent callback collisions after subscribe
    const channelName = 'app-realtime-sync-v1';
    const channel = supabase
      .channel(channelName)
      // 1. ORDERS
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const updatedOrder = mapOrderFromDb(payload.new);
          if (!updatedOrder) return;
          const curProfile = userProfileRef.current;
          const cleanPhone = (p) => String(p || '').replace(/\D/g, '').slice(-10);
          const p1 = cleanPhone(curProfile?.phone);
          const p2 = cleanPhone(updatedOrder.phone);
          const cleanName = (curProfile?.name || '').trim().toLowerCase();

          setOrders(prev => {
            const idx = prev.findIndex(o => o.id === updatedOrder.id);
            const isAlreadyInList = idx >= 0;
            const isMyOrder = Boolean(
              isAlreadyInList ||
              !curProfile ||
              (curProfile?.id && (payload.new.user_id === curProfile.id || payload.new.userId === curProfile.id || String(payload.new.user_id) === String(curProfile.id))) ||
              (p1 && p2 && p1 === p2) ||
              (cleanName && updatedOrder.userName && updatedOrder.userName.trim().toLowerCase() === cleanName) ||
              !updatedOrder.phone
            );

            if (!isMyOrder) return prev;

            if (idx >= 0) {
              const copy = [...prev];
              const oldOrder = copy[idx];
              if (oldOrder && (oldOrder.status !== updatedOrder.status || oldOrder.paymentStatus !== updatedOrder.paymentStatus)) {
                let statusTitle = `Order Status: ${updatedOrder.status.toUpperCase().replace(/_/g, ' ')}`;
                let statusMsg = `Your order #${updatedOrder.id.slice(-6)} is now ${updatedOrder.status.replace(/_/g, ' ')}.`;
                if (oldOrder.paymentStatus !== updatedOrder.paymentStatus && updatedOrder.paymentStatus === 'paid') {
                  statusTitle = 'Payment Received!';
                  statusMsg = `Payment for order #${updatedOrder.id.slice(-6)} has been confirmed (Paid).`;
                }
                // Send directly to Mobile System Notification Drawer
                displayLocalNotification(statusTitle, statusMsg, {
                  orderId: String(updatedOrder.id),
                  status: String(updatedOrder.status),
                  screen: 'order_details'
                }).catch(() => { });
              }
              copy[idx] = updatedOrder;
              setCachedData('salbeau_cache_orders', copy);
              return copy;
            }
            const nextList = [updatedOrder, ...prev];
            setCachedData('salbeau_cache_orders', nextList);
            return nextList;
          });
        } else if (payload.eventType === 'DELETE') {
          const deletedId = payload.old?.id;
          if (deletedId) {
            setOrders(prev => prev.filter(o => o.id !== deletedId));
          }
        }
      })
      // 2. USERS (profile, role, verification status)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, (payload) => {
        const u = payload.new;
        const curProfile = userProfileRef.current;
        if (u && (u.phone === curProfile?.phone || u.id === curProfile?.id)) {
          setUserProfile(prev => {
            const nextRole = u.role || prev.role || 'general';
            if (nextRole !== userRoleRef.current) {
              setUserRole(nextRole);
            }
            return {
              ...prev,
              user_code: u.user_code || u.userCode || prev.user_code || prev.userCode,
              userCode: u.user_code || u.userCode || prev.userCode || prev.user_code,
              name: u.full_name || u.name || prev.name,
              role: nextRole,
              verificationStatus: u.verification_status || prev.verificationStatus,
              b2bVerified: u.b2b_verified !== undefined ? Boolean(u.b2b_verified) : prev.b2bVerified,
              verificationSubmittedAt: u.verification_submitted_at || prev.verificationSubmittedAt,
              verificationApprovedAt: u.verification_approved_at || prev.verificationApprovedAt,
              verificationRejectedAt: u.verification_rejected_at || prev.verificationRejectedAt,
              verifiedBy: u.verified_by || prev.verifiedBy,
              businessName: u.business_name || prev.businessName,
              branch: u.branch || prev.branch,
              email: u.email || prev.email,
              city: u.city || prev.city,
              state: u.state || prev.state,
              pincode: u.pincode || prev.pincode
            };
          });
        }
      })
      // 2b. B2B VERIFICATIONS (application status and rejection notes)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'b2b_verifications' }, (payload) => {
        const v = payload.new;
        const curProf = userProfileRef.current;
        if (v && (v.user_id === curProf?.id || v.phone === curProf?.phone)) {
          setUserVerificationRecord(v);
          if (v.verification_status) {
            const st = String(v.verification_status).toLowerCase().trim();
            const approvedNow = (st === 'approved' || st === 'verified') && v.b2b_verified !== false;
            setUserProfile(prev => ({
              ...prev,
              verificationStatus: st,
              b2bVerified: approvedNow,
              rejectionReason: v.rejection_reason || null
            }));
          }
        }
      })
      // 2c. NOTIFICATIONS (In-App & Push Notification Center Realtime Sync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, (payload) => {
        const notif = payload.new;
        if (!notif) return;
        const curProfile = userProfileRef.current;
        const cleanPhone = (curProfile?.phone || '').trim();
        const cleanId = (curProfile?.id || '').trim();
        const isForMe = Boolean(
          !curProfile ||
          (cleanId && notif.user_id === cleanId) ||
          (cleanPhone && notif.user_id === cleanPhone) ||
          notif.target === 'all' ||
          notif.target === curProfile?.role ||
          notif.target === 'b2c'
        );
        if (!isForMe) return;

        if (payload.eventType === 'INSERT') {
          setNotifications(prev => [notif, ...prev.filter(n => n.id !== notif.id)]);
          if (!notif.is_read) {
            // Post directly to Android / iOS System Notification Tray & Lock Screen
            displayLocalNotification(
              notif.title || 'Salbeau Notification',
              notif.message || '',
              {
                orderId: String(notif.data?.orderId || notif.data?.orderNumber || ''),
                type: String(notif.type || notif.data?.eventType || 'general'),
                screen: String(notif.data?.screen || (notif.data?.orderId ? 'order_details' : 'home')),
                id: String(notif.id || '')
              }
            ).catch(() => { });
          }
        } else if (payload.eventType === 'UPDATE') {
          setNotifications(prev => prev.map(n => n.id === notif.id ? notif : n));
        } else if (payload.eventType === 'DELETE') {
          if (payload.old?.id) {
            setNotifications(prev => prev.filter(n => n.id !== payload.old.id));
          }
        }
      })
      // 3. BRANDS & APP CONFIGS
      .on('postgres_changes', { event: '*', schema: 'public', table: 'brands' }, (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          if (payload.new && payload.new.id === 'salbeau_store_settings') {
            if (payload.new.logo) {
              try {
                const parsedSettings = JSON.parse(payload.new.logo);
                if (parsedSettings && typeof parsedSettings === 'object') {
                  setStoreSettings(prev => ({
                    ...prev,
                    ...parsedSettings,
                    identity: { ...prev.identity, ...(parsedSettings.identity || {}) },
                    delivery: { ...prev.delivery, ...(parsedSettings.delivery || {}) },
                    payments: { ...prev.payments, ...(parsedSettings.payments || {}) },
                    operations: { ...prev.operations, ...(parsedSettings.operations || {}) },
                    policies: { ...prev.policies, ...(parsedSettings.policies || {}) },
                  }));
                  try {
                    storage.setItem('salbeau_store_settings_cache', JSON.stringify(parsedSettings));
                  } catch (_) { }
                }
              } catch (e) {
                fetchStoreSettings();
              }
            } else {
              fetchStoreSettings();
            }
            return;
          }
          if (payload.new && payload.new.id === 'app_pricing_discount_config' && payload.new.logo) {
            try {
              const parsedPricing = JSON.parse(payload.new.logo);
              if (parsedPricing && typeof parsedPricing === 'object') {
                setPricingRules(parsedPricing);
              }
            } catch (e) { }
            return;
          }
          if (payload.new && payload.new.id === 'app_category_order_config' && payload.new.logo) {
            try {
              const parsedCatList = JSON.parse(payload.new.logo);
              if (Array.isArray(parsedCatList)) {
                setRawCategories(parsedCatList.map(mapCategoryFromDb));
              }
            } catch (e) { }
            return;
          }
          if (payload.new && payload.new.id === 'salbeau_category_subcategory_hierarchy' && payload.new.logo) {
            try {
              const parsedHier = JSON.parse(payload.new.logo);
              if (parsedHier) {
                setLiveCategoryHierarchy(parsedHier);
                if (Array.isArray(parsedHier.categories)) {
                  setRawCategories(parsedHier.categories.map(mapCategoryFromDb));
                }
                if (Array.isArray(parsedHier.subcategories)) {
                  setSubcategories(parsedHier.subcategories);
                }
                if (Array.isArray(parsedHier.leafCategories)) {
                  setLeafCategories(parsedHier.leafCategories);
                }
              }
            } catch (e) { }
            return;
          }
          if (payload.new && payload.new.id === 'app_home_section_visibility' && payload.new.logo) {
            try {
              const parsedVisibility = JSON.parse(payload.new.logo);
              if (parsedVisibility && typeof parsedVisibility === 'object') {
                setHomeSectionVisibility(prev => ({ ...prev, ...parsedVisibility }));
              }
            } catch (e) { }
            return;
          }
          if (payload.new && payload.new.id === 'app_recommendation_config' && payload.new.logo) {
            try {
              const parsedRec = JSON.parse(payload.new.logo);
              if (parsedRec && typeof parsedRec === 'object') {
                setRecommendationConfig(prev => ({ ...prev, ...parsedRec }));
              }
            } catch (e) { }
            return;
          }
          if (payload.new && payload.new.id === 'app_all_category_image') {
            const imgVal = String(payload.new.logo || '');
            setAllCategoryImage(imgVal);
            storage.setItem('salbeau_all_category_image', JSON.stringify(imgVal)).catch(() => { });
            return;
          }
          if (payload.new && payload.new.id === 'app_central_banners_master' && payload.new.logo) {
            try {
              const parsedCentral = JSON.parse(payload.new.logo);
              if (Array.isArray(parsedCentral)) {
                setAllBanners(parsedCentral);
                storage.setItem('salbeau_central_banners', JSON.stringify(parsedCentral)).catch(() => { });
                setHomeBanners(parsedCentral);
                storage.setItem('salbeau_home_banners', JSON.stringify(parsedCentral)).catch(() => { });
                prefetchImageUrls(parsedCentral.flatMap(b => [b?.mobileImageUrl, b?.imageUrl, b?.image]).filter(Boolean), 20);
              }
            } catch (e) { }
            return;
          }

          if (payload.new && payload.new.id === 'app_home_banners' && payload.new.logo) {
            try {
              const parsedBanners = JSON.parse(payload.new.logo);
              if (Array.isArray(parsedBanners)) {
                setHomeBanners(parsedBanners);
                storage.setItem('salbeau_home_banners', JSON.stringify(parsedBanners)).catch(() => { });
                prefetchImageUrls(parsedBanners.flatMap(b => [b?.mobileImageUrl, b?.imageUrl, b?.image]).filter(Boolean), 20);
              }
            } catch (e) { }
            return;
          }

          if (payload.new && (
            payload.new.id === 'app_brand_category_map' ||
            payload.new.id === 'app_home_banners' ||
            payload.new.id === 'app_pricing_discount_config' ||
            payload.new.id === 'app_category_order_config' ||
            payload.new.id === 'salbeau_category_subcategory_hierarchy' ||
            payload.new.id === 'app_home_section_visibility' ||
            payload.new.id === 'app_recommendation_config' ||
            payload.new.id === 'salbeau_customer_search_requests'
          )) {
            return;
          }

          const b = payload.new;
          const updatedBrand = {
            id: b.id,
            name: b.name,
            category: b.category || '',
            categories: b.category ? [b.category] : [],
            enabled: b.enabled !== false && b.enabled !== 'false' && b.enabled !== 0 && b.status !== 'hidden' && b.status !== 'disabled',
            logo: b.logo || '',
            sort_order: Number(b.sort_order ?? 99999)
          };
          setBrands(prev => {
            const idx = prev.findIndex(item => item.id === updatedBrand.id || (item.name && b.name && item.name.trim().toLowerCase() === b.name.trim().toLowerCase()));
            let updatedList;
            if (idx >= 0) {
              updatedList = [...prev];
              updatedList[idx] = { ...updatedList[idx], ...updatedBrand };
            } else {
              updatedList = [...prev, updatedBrand];
            }
            const sorted = updatedList.sort((a, b) => ((Number(a.sort_order) || 99999) - (Number(b.sort_order) || 99999)) || (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base', numeric: true }));
            storage.setItem('salbeau_cache_brands', JSON.stringify(sorted)).catch(() => { });
            return sorted;
          });
        } else if (payload.eventType === 'DELETE') {
          const deletedId = payload.old?.id;
          if (deletedId) {
            setBrands(prev => {
              const remaining = prev.filter(b => b.id !== deletedId);
              storage.setItem('salbeau_cache_brands', JSON.stringify(remaining)).catch(() => { });
              return remaining;
            });
            setSelectedBrand(prev => (prev && prev.id === deletedId ? null : prev));
          }
        }
      })
      // 4. CATEGORIES
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const updatedCat = mapCategoryFromDb(payload.new);
          setRawCategories(prev => {
            const idx = prev.findIndex(item => item.id === updatedCat.id);
            let updated;
            if (idx >= 0) {
              updated = [...prev];
              updated[idx] = updatedCat;
            } else {
              updated = [...prev, updatedCat];
            }
            const sorted = updated.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
            setCachedData('salbeau_cache_categories', sorted);
            return sorted;
          });
          setSelectedCategory(prev => {
            if (prev && (prev.id === updatedCat.id || prev.name === updatedCat.name)) {
              return updatedCat.enabled === false ? null : { ...prev, ...updatedCat };
            }
            return prev;
          });
        } else if (payload.eventType === 'DELETE') {
          const deletedId = payload.old?.id;
          if (deletedId) {
            setRawCategories(prev => {
              const remaining = prev.filter(c => c.id !== deletedId);
              setCachedData('salbeau_cache_categories', remaining);
              return remaining;
            });
            setSelectedCategory(prev => (prev && (prev.id === deletedId || prev.name === deletedId) ? null : prev));
            setSubcategories(prev => prev.filter(s => s.categoryId !== deletedId && s.category_id !== deletedId));
          }
        }
      })
      // 5. SUBCATEGORIES
      .on('postgres_changes', { event: '*', schema: 'public', table: 'subcategories' }, (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const s = payload.new;
          const updatedSub = {
            id: s.id,
            categoryId: s.category_id || s.categoryId,
            name: s.name,
            image: s.image || '',
            tagline: s.tagline || '',
            sort_order: Number(s.sort_order || 1),
            enabled: s.enabled !== false && s.enabled !== 'false' && s.enabled !== 0,
            leafCategories: []
          };
          setSubcategories(prev => {
            const idx = prev.findIndex(item => item.id === updatedSub.id);
            let updated;
            if (idx >= 0) {
              updated = [...prev];
              updated[idx] = { ...updated[idx], ...updatedSub };
            } else {
              updated = [...prev, updatedSub];
            }
            return updated.sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
          });
        } else if (payload.eventType === 'DELETE') {
          const deletedId = payload.old?.id;
          if (deletedId) {
            setSubcategories(prev => prev.filter(s => s.id !== deletedId));
          }
        }
      })
      // 6. PRODUCTS (instant sync for Add, Edit, Delete, Prices, Variants, Shades, Barcode, Images)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          if (payload.new?.is_deleted === true) {
            const deletedId = payload.new?.id;
            if (deletedId) {
              setProducts(prev => {
                const remaining = prev.filter(item => item.id !== deletedId);
                try {
                  const slim = remaining.slice(0, 100).map(({ additionalInfo, specifications, ingredients, ...rest }) => rest);
                  setCachedData('salbeau_cache_products', slim);
                } catch (_) { }
                return remaining;
              });
              _setSelectedProduct(prev => (prev && prev.id === deletedId ? null : prev));
              setCart(prev => prev.filter(item => (item.product?.id || item.id) !== deletedId && !item.id?.startsWith(deletedId + '_')));
              setFavorites(prev => prev.filter(item => (item.id || item) !== deletedId));
            }
            return;
          }
          const mappedProduct = mapProductFromDb(payload.new);
          if (!mappedProduct) return;
          const updatedProduct = sanitizeProductPricingForRole(
            mappedProduct,
            getEffectivePricingRole(userProfileRef.current)
          );
          if (updatedProduct.image || (Array.isArray(updatedProduct.images) && updatedProduct.images.length > 0)) {
            prefetchImageUrls([updatedProduct.image, ...(updatedProduct.images || [])].filter(Boolean), 10);
          }

          setProducts(prev => {
            const idx = prev.findIndex(item => item.id === updatedProduct.id);
            let next;
            if (idx >= 0) {
              next = [...prev];
              next[idx] = updatedProduct;
            } else {
              next = [updatedProduct, ...prev];
            }
            try {
              const slim = next.slice(0, 100).map(({ additionalInfo, specifications, ingredients, ...rest }) => rest);
              setCachedData('salbeau_cache_products', slim);
            } catch (_) { }
            return next;
          });

          // Reconcile selectedProduct: update if still active, or clear if product was disabled
          _setSelectedProduct(prev => {
            if (prev && prev.id === updatedProduct.id) {
              if (!updatedProduct.enabled || updatedProduct.status === 'inactive' || updatedProduct.status === 'draft') {
                return null;
              }
              return { ...prev, ...updatedProduct };
            }
            return prev;
          });

          // Reconcile Cart: if product became disabled/inactive/draft, remove it.
          // If variant in cart was deleted by Admin, remove it. Otherwise, update product & shade.
          setCart(prev => {
            if (!updatedProduct.enabled || updatedProduct.status === 'inactive' || updatedProduct.status === 'draft') {
              return prev.filter(item => (item.product?.id || item.id) !== updatedProduct.id && !item.id?.startsWith(updatedProduct.id + '_'));
            }
            let hasItem = false;
            const nextCart = prev.map(item => {
              if (item.product?.id === updatedProduct.id) {
                hasItem = true;
                let updatedShade = item.shade;
                if (item.shade && Array.isArray(updatedProduct.shades)) {
                  const shadeMatch = updatedProduct.shades.find(s => s.id === item.shade.id || s.name === item.shade.name);
                  if (shadeMatch) {
                    updatedShade = shadeMatch;
                  } else {
                    // Variant was removed by Admin; remove from cart
                    return null;
                  }
                }
                let updatedPurchaseOption = item.purchaseOption;
                if (item.purchaseOption && Array.isArray(updatedProduct.purchaseOptions)) {
                  const liveOpt = getVisiblePurchaseOptionsForUser(updatedProduct, effectivePricingRole).find(
                    o => o.id === item.purchaseOption.id ||
                      (o.optionType === item.purchaseOption.optionType && o.optionName === item.purchaseOption.optionName)
                  );
                  if (liveOpt) {
                    updatedPurchaseOption = liveOpt;
                  }
                }
                return {
                  ...item,
                  product: updatedProduct,
                  shade: updatedShade,
                  purchaseOption: updatedPurchaseOption,
                  optionPrice: updatedPurchaseOption?.effectivePrice ?? item.optionPrice ?? null
                };
              }
              return item;
            }).filter(Boolean);
            return hasItem ? nextCart : prev;
          });

          // Reconcile Favorites
          setFavorites(prev => {
            const idx = prev.findIndex(item => item.id === updatedProduct.id);
            if (idx >= 0) {
              if (!updatedProduct.enabled || updatedProduct.status === 'inactive' || updatedProduct.status === 'draft') {
                return prev.filter(item => item.id !== updatedProduct.id);
              }
              const copy = [...prev];
              copy[idx] = updatedProduct;
              return copy;
            }
            return prev;
          });
        } else if (payload.eventType === 'DELETE') {
          const deletedId = payload.old?.id;
          if (deletedId) {
            setProducts(prev => {
              const remaining = prev.filter(item => item.id !== deletedId);
              try {
                const slim = remaining.slice(0, 100).map(({ additionalInfo, specifications, ingredients, ...rest }) => rest);
                setCachedData('salbeau_cache_products', slim);
              } catch (_) { }
              return remaining;
            });
            _setSelectedProduct(prev => (prev && prev.id === deletedId ? null : prev));
            setCart(prev => prev.filter(item => (item.product?.id || item.id) !== deletedId && !item.id?.startsWith(deletedId + '_')));
            setFavorites(prev => prev.filter(item => (item.id || item) !== deletedId));
          }
        }
      })
      // 7. FAVORITES
      .on('postgres_changes', { event: '*', schema: 'public', table: 'favorites' }, (payload) => {
        const curP = userProfileRef.current;
        const userId = curP?.id || ('u_' + (curP?.phone || '').replace(/\D/g, '')) || 'guest_user';
        if (payload.eventType === 'INSERT' && payload.new && payload.new.user_id === userId) {
          const matchedProd = productsRef.current.find(p => p.id === payload.new.product_id);
          if (matchedProd) {
            setFavorites(prev => prev.some(p => p.id === matchedProd.id) ? prev : [matchedProd, ...prev]);
          }
        } else if (payload.eventType === 'DELETE' && payload.old && payload.old.user_id === userId) {
          setFavorites(prev => prev.filter(p => p.id !== payload.old.product_id));
        }
      })
      // 8. ORDERS (Live real-time sync for order status, cash collection, and payment verification)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        const curP = userProfileRef.current;
        const rawPhone = (curP?.phone || '').trim();
        const rawId = (curP?.id || '').trim();
        const digits10 = rawPhone.replace(/\D/g, '').slice(-10);

        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const row = payload.new;
          if (!row) return;

          const rowPhone = String(row.phone || '').replace(/\D/g, '').slice(-10);
          const rowUserId = String(row.user_id || '');
          const isUserOrder =
            (digits10 && rowPhone && digits10 === rowPhone) ||
            (rawId && rowUserId && (rawId === rowUserId || rowUserId.includes(rawId)));

          if (isUserOrder) {
            const mapped = mapOrderFromDb(row);
            if (mapped) {
              setOrders(prev => {
                const idx = prev.findIndex(o => o.id === mapped.id);
                let next;
                if (idx >= 0) {
                  next = [...prev];
                  next[idx] = { ...prev[idx], ...mapped };
                } else {
                  next = [mapped, ...prev];
                }
                setCachedData('salbeau_cache_orders', next);
                return next;
              });
            }
          }
        } else if (payload.eventType === 'DELETE') {
          const deletedId = payload.old?.id;
          if (deletedId) {
            setOrders(prev => {
              const next = prev.filter(o => o.id !== deletedId);
              setCachedData('salbeau_cache_orders', next);
              return next;
            });
          }
        }
      })
      .subscribe((status, err) => {
        if (status === 'SUBSCRIBED') {
          // Active realtime subscription
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          if (!isCleaningUp) {
            clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(() => {
              if (!isCleaningUp) fetchCatalog();
            }, 10000);
          }
        }
        // status === 'CLOSED' is normal teardown during unmount; no warning or reconnect needed
      });

    return () => {
      isCleaningUp = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      try {
        supabase.removeChannel(channel);
      } catch (_) { }
    };
  }, [fetchCatalog]);

  // Load user orders in background on demand or user change with robust phone normalization
  const ordersRef = useRef(orders);
  useEffect(() => { ordersRef.current = orders; }, [orders]);

  const fetchUserOrders = useCallback(async () => {
    const rawPhone = (userProfile?.phone || '').trim();
    const rawId = (userProfile?.id || '').trim();
    const digits10 = rawPhone.replace(/\D/g, '').slice(-10);

    // If profile is not loaded yet, don't wipe out existing cached orders
    if (!rawPhone && !rawId) {
      return ordersRef.current;
    }

    try {
      if (IS_POSTGRES_API_MODE) {
        const jwt = await storage.getItem(API_JWT_STORAGE_KEY);
        if (!jwt) {
          return ordersRef.current;
        }
        const pgOrders = await apiRequest('/api/orders');
        const rows = Array.isArray(pgOrders?.orders) ? pgOrders.orders : [];
        const mapped = rows.map(mapOrderFromDb).filter(Boolean);
        setOrders(mapped);
        setCachedData('salbeau_cache_orders', mapped);
        return mapped;
      }

      // Automatic 60-Day Cutoff for Customer Order History (Asia/Kolkata / IST)
      // Customers (both B2C Retail & B2B Trade) view only orders from the last 60 days.
      // Database & Admin Panel retain 100% of historical records.
      const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;
      const cutoffDate = new Date(Date.now() - sixtyDaysMs);
      const cutoffIso = cutoffDate.toISOString();

      let query = supabase
        .from('orders')
        .select('*')
        .gte('date', cutoffIso)
        .order('date', { ascending: false })
        .range(0, 99);
      const conds = [];
      if (rawPhone) conds.push(`phone.eq.${rawPhone}`);
      if (digits10 && digits10.length >= 10) {
        conds.push(`phone.eq.${digits10}`);
        conds.push(`phone.eq.+91${digits10}`);
        conds.push(`phone.eq.+91 ${digits10}`);
        conds.push(`phone.eq.+91 ${digits10.slice(0, 5)} ${digits10.slice(5)}`);
      }
      if (rawId) {
        conds.push(`user_id.eq.${rawId}`);
      }

      if (conds.length > 0) {
        query = query.or(conds.join(','));
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const cutoffTime = cutoffDate.getTime();
        const mapped = data.map(mapOrderFromDb).filter(o => {
          if (!o) return false;
          const t = new Date(o.date || o.placedAt || o.created_at).getTime();
          return !isNaN(t) ? t >= cutoffTime : true;
        });

        setOrders(mapped);
        setCachedData('salbeau_cache_orders', mapped);
        return mapped;
      }
    } catch (err) {
      const msg = String(err?.message || err || '');
      if (err?.name !== 'AbortError' && !/unauthorized/i.test(msg)) {
        console.warn('fetchUserOrders error:', err);
      }
    }
    return ordersRef.current;
  }, [userProfile?.phone, userProfile?.id]);

  useEffect(() => {
    fetchUserOrders();
  }, [fetchUserOrders]);

  // In-App Notification Center helpers & PostgreSQL queries
  const fetchNotifications = useCallback(async () => {
    const cleanPhone = (userProfile?.phone || '').trim();
    const cleanId = (userProfile?.id || '').trim();
    try {
      let query = supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(60);
      if (cleanPhone || cleanId) {
        const conds = [];
        if (cleanPhone) conds.push(`user_id.eq.${cleanPhone}`);
        if (cleanId) conds.push(`user_id.eq.${cleanId}`);
        query = query.or(conds.join(','));
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        setNotifications(data);
      }
    } catch (e) {
      console.warn('fetchNotifications error:', e);
    }
  }, [userProfile?.phone, userProfile?.id]);

  const markNotificationAsRead = useCallback(async (notifId) => {
    setNotifications(prev => prev.map(n => n.id === notifId ? { ...n, is_read: true } : n));
    try {
      await supabase.from('notifications').update({ is_read: true }).eq('id', notifId);
    } catch (e) {
      console.warn('markNotificationAsRead error:', e);
    }
  }, []);

  const markAllNotificationsAsRead = useCallback(async () => {
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    try {
      const cleanPhone = (userProfile?.phone || '').trim();
      const cleanId = (userProfile?.id || '').trim();
      let query = supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
      if (cleanPhone || cleanId) {
        const conds = [];
        if (cleanPhone) conds.push(`user_id.eq.${cleanPhone}`);
        if (cleanId) conds.push(`user_id.eq.${cleanId}`);
        query = query.or(conds.join(','));
      }
      await query;
    } catch (e) {
      console.warn('markAllNotificationsAsRead error:', e);
    }
  }, [userProfile?.phone, userProfile?.id]);

  const dismissOrderStatusNotification = useCallback(() => { }, []);

  // Handle System Tray Notification Clicks & Deep-Linking (Cold & Warm)
  // Protected: Unauthenticated users are redirected to login and protected order details are hidden
  const handleSystemNotificationTap = useCallback((data) => {
    if (!data) return;
    const orderId = data.orderId || data.order_id || data.orderNumber;
    const targetScreen = data.screen || data.targetScreen;

    const isAuthenticated = Boolean(userProfile?.isProfileComplete && userProfile?.phone);
    if (!isAuthenticated) {
      console.log('[Push Notification] User is not authenticated. Storing deep link and redirecting to login...');
      setPendingNotificationDeepLink(data);
      try {
        storage.setItem('salbeau_pending_deep_link', JSON.stringify(data));
      } catch (_) { }
      setSelectedOrderIdForDetails(null);
      setCurrentScreen('login');
      return;
    }

    if (orderId) {
      // Permission verification: ensure the order belongs to this authenticated user
      const cleanPhone = (userProfile?.phone || '').replace(/\D/g, '').slice(-10);
      const isOwner = (orders || []).some(o => {
        if (o.id !== orderId) return false;
        const oPhone = (o.phone || '').replace(/\D/g, '').slice(-10);
        return (cleanPhone && oPhone && cleanPhone === oPhone) ||
          (userProfile?.id && (o.userId === userProfile.id || o.user_id === userProfile.id));
      });

      if (orders.length > 0 && !isOwner) {
        console.warn('[Security] Logged-in user is not authorized to access order #', orderId);
        setCurrentScreen('home');
        return;
      }

      setSelectedOrderIdForDetails(orderId);
      setCurrentScreen('order_details');
    } else if (targetScreen) {
      setCurrentScreen(targetScreen);
    } else if (data.type === 'order_status' || (data.eventType && String(data.eventType).startsWith('order_'))) {
      setCurrentScreen('orders');
    } else if (data.type === 'b2b_approved' || data.type === 'b2b_update') {
      setCurrentScreen('profile');
    } else {
      setCurrentScreen('home');
    }
  }, [userProfile?.isProfileComplete, userProfile?.phone, userProfile?.id, orders, setCurrentScreen]);

  // Handle post-login deep link redirection
  const resolvePostLoginDeepLink = useCallback(async (authenticatedUser) => {
    let deepLink = pendingNotificationDeepLink;
    if (!deepLink) {
      try {
        const saved = await storage.getItem('salbeau_pending_deep_link');
        if (saved) deepLink = JSON.parse(saved);
      } catch (_) { }
    }
    if (!deepLink) return false;

    setPendingNotificationDeepLink(null);
    try {
      await storage.removeItem('salbeau_pending_deep_link');
    } catch (_) { }

    const orderId = deepLink.orderId || deepLink.order_id || deepLink.orderNumber;
    const targetScreen = deepLink.screen || deepLink.targetScreen;

    if (orderId) {
      const cleanPhone = (authenticatedUser?.phone || '').replace(/\D/g, '').slice(-10);
      const isOwner = (orders || []).some(o => {
        if (o.id !== orderId) return false;
        const oPhone = (o.phone || '').replace(/\D/g, '').slice(-10);
        return (cleanPhone && oPhone && cleanPhone === oPhone) ||
          (authenticatedUser?.id && (o.userId === authenticatedUser.id || o.user_id === authenticatedUser.id));
      });

      if (orders.length > 0 && !isOwner) {
        console.warn('[Security] Logged-in user is not authorized to access order #', orderId);
        setCurrentScreen('home');
        return true;
      }

      setSelectedOrderIdForDetails(orderId);
      setCurrentScreen('order_details');
      return true;
    }

    if (targetScreen) {
      setCurrentScreen(targetScreen);
      return true;
    }

    return false;
  }, [pendingNotificationDeepLink, orders, setCurrentScreen]);

  // Native Android FCM & Notifications synchronization (Guarded against repeated callback execution)
  const fcmSyncMountedRef = useRef(false);
  useEffect(() => {
    fetchNotifications();
    const cleanPhone = (userProfile?.phone || '').trim();
    const cleanId = (userProfile?.id || '').trim();

    // Request FCM token & Android 13+ runtime permission
    requestFCMToken(cleanId, cleanPhone);

    if (fcmSyncMountedRef.current) return;
    fcmSyncMountedRef.current = true;

    // 1. Cold Launch: Check if app was opened by clicking a system notification in tray
    getInitialNotification().then((initial) => {
      if (initial) {
        console.log('[System Tray Cold Launch]:', initial);
        handleSystemNotificationTap(initial);
      }
    }).catch(() => { });

    // 2. Warm Launch: Listen for system notification clicks while app is open / backgrounded
    const unsubTap = setupNotificationTapListener((tapPayload) => {
      console.log('[System Tray Warm Tap]:', tapPayload);
      handleSystemNotificationTap(tapPayload);
    });

    // 3. Foreground Push: Deliver directly to OS System Notification Drawer
    const unsubFCM = setupFCMForegroundListener((pushData) => {
      fetchNotifications();
      displayLocalNotification(pushData.title, pushData.message, {
        ...(pushData.data || {}),
        orderId: pushData.data?.orderId,
        screen: pushData.data?.screen || (pushData.data?.orderId ? 'order_details' : 'home')
      }).catch(() => { });
    });

    return () => {
      if (typeof unsubTap === 'function') unsubTap();
      if (typeof unsubFCM === 'function') unsubFCM();
    };
  }, [userProfile?.phone, userProfile?.id]);

  // Personalized Real-time & In-App Welcome Notification on User Login
  const triggerLoginWelcomeNotification = useCallback(async (profileOverride = null) => {
    const profile = profileOverride || userProfileRef.current;
    if (!profile || !profile.phone) return;

    const cleanPhone = (profile.phone || '').trim();
    const cleanDigits = cleanPhone.replace(/\D/g, '');
    const name = (profile.name || profile.fullName || '').trim() || 'Beauty Lover';
    const role = (profile.role || userRoleRef.current || 'general').toLowerCase();

    // Ensure FCM token registration on login
    requestFCMToken(profile.id, cleanPhone).catch(() => { });

    // 1. Personalized title & greeting tailored to customer role/persona
    let title = `Welcome to Salbeau, ${name}! ✨`;
    let message = 'Discover authentic luxury cosmetics, curated shades, and exclusive beauty deals for your skin.';

    if (role.includes('salon') || role.includes('parlour')) {
      title = `Welcome to Salbeau Salon Pro, ${name}! 🏛️`;
      message = 'Your salon wholesale rates, bulk tier savings, and priority dispatch are ready.';
    } else if (role.includes('artist') || role.includes('mua')) {
      title = `Welcome to Salbeau Pro MUA, ${name}! 💄`;
      message = 'Access professional makeup artist discounts, master kits, and bulk tier rates.';
    } else if (role.includes('beautician')) {
      title = `Welcome to Salbeau Beautician Partner, ${name}! 🌸`;
      message = 'Explore specialized beautician pricing, salon packs, and verified cosmetic products.';
    } else if (role.includes('wholesale') || role.includes('reseller')) {
      title = `Welcome to Salbeau Wholesale, ${name}! 📦`;
      message = 'Direct B2B distribution rates, bulk purchase discounts, and GST invoice billing unlocked.';
    }

    // Deliver directly to Android / iOS System Notification Tray
    displayLocalNotification(title, message, {
      type: 'welcome',
      eventType: 'login_welcome',
      screen: 'home'
    }).catch(() => { });

    // 3. Persistent Notification Center item in local state
    const newNotifItem = {
      id: `notif_welcome_${cleanDigits}_${Date.now()}`,
      user_id: cleanPhone,
      title,
      message,
      type: 'welcome',
      data: { eventType: 'login_welcome', role, name },
      is_read: false,
      created_at: new Date().toISOString()
    };

    setNotifications(prev => [newNotifItem, ...prev.filter(n => n.type !== 'welcome' || n.id !== newNotifItem.id)]);

    // 4. Persist to PostgreSQL notifications table in background
    try {
      await supabase.from('notifications').insert([{
        user_id: cleanPhone,
        title,
        message,
        type: 'welcome',
        data: { eventType: 'login_welcome', role, name },
        is_read: false
      }]);
    } catch (e) {
      console.warn('Welcome notification db insert skipped/offline:', e?.message);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Server-side session verification and sync on app startup / refresh
  useEffect(() => {
    let isMounted = true;
    const verifySession = async () => {
      let session = getInitialAuthSession();
      if (!session) {
        try {
          const raw = await storage.getItem(AUTH_SESSION_KEY);
          if (raw) session = JSON.parse(raw);
        } catch (_) { }
      }
      if (!session || !session.phone) return;

      const cleanDigits = session.phone.replace(/\D/g, '');
      const last10Digits = cleanDigits.slice(-10);
      try {
        let dbUser = null;
        if (IS_POSTGRES_API_MODE) {
          const lookupPhone = last10Digits || cleanDigits;
          if (!lookupPhone) return;
          const res = await apiRequest(`/api/auth/lookup?phone=${encodeURIComponent(lookupPhone)}`);
          const accounts = Array.isArray(res?.accounts) ? res.accounts : [];
          dbUser = accounts.find((a) => session.userId && a.id === session.userId) || accounts[0] || null;
        } else {
          const candidateFilters = [
            session.userId ? `id.eq.${session.userId}` : null,
            `id.eq.u_${cleanDigits}`,
            `phone.eq.${session.phone}`,
            last10Digits ? `phone.ilike.%${last10Digits}%` : null
          ].filter(Boolean).join(',');

          const { data, error } = await supabase
            .from('users')
            .select('*')
            .or(candidateFilters)
            .limit(1)
            .maybeSingle();

          if (!isMounted) return;

          if (error) {
            console.warn('Session verification network note:', error.message);
            return;
          }
          dbUser = data;
        }

        if (!isMounted) return;

        if (!dbUser) {
          // Maintain local authenticated session across refreshes/reopens until user explicitly clicks Logout
          return;
        }

        if (dbUser && dbUser.name && dbUser.name.trim().length >= 2) {
          let meta = {};
          if (dbUser.business_name) {
            try { meta = JSON.parse(dbUser.business_name); } catch (e) { }
          }
          const city = dbUser.city || meta.city || '';
          const state = dbUser.state || meta.state || '';
          const pincode = dbUser.pincode || meta.pincode || '';
          const email = dbUser.email || meta.email || '';
          const fullAddr = (city && state) ? `${city}, ${state}${pincode ? ` - ${pincode}` : ''}` : '';

          const cleanBizName = (dbUser.business_name && !dbUser.business_name.startsWith('{'))
            ? dbUser.business_name
            : (dbUser.role !== 'general' ? `${dbUser.name} Studio` : '');

          const updatedProfile = {
            id: dbUser.id,
            name: dbUser.name,
            phone: dbUser.phone || session.phone,
            email: email,
            pincode: pincode,
            city: city,
            state: state,
            role: dbUser.role || session.role || 'general',
            businessName: cleanBizName,
            address: fullAddr,
            isProfileComplete: true,
            verificationStatus: dbUser.verification_status || 'not_submitted',
            b2bVerified: Boolean(dbUser.b2b_verified === true || dbUser.b2b_verified === 'true'),
            verificationSubmittedAt: dbUser.verification_submitted_at || null,
            verificationApprovedAt: dbUser.verification_approved_at || null,
            verificationRejectedAt: dbUser.verification_rejected_at || null,
            verifiedBy: dbUser.verified_by || null,
            rejectionReason: dbUser.rejection_reason || null,
          };

          setUserProfile(updatedProfile);
          if (dbUser.role) setUserRole(dbUser.role);

          const defaultAddr = {
            id: `addr_${dbUser.id}`,
            label: 'Home',
            name: dbUser.name,
            phone: dbUser.phone || session.phone,
            text: fullAddr || `${dbUser.name}'s Address`,
            isDefault: true
          };
          setAddresses(prev => prev.length > 0 ? prev : [defaultAddr]);

          const refreshedSession = {
            ...session,
            userId: dbUser.id,
            role: dbUser.role || 'general',
            isProfileComplete: true,
            profile: updatedProfile,
            addresses: [defaultAddr]
          };
          await storage.setItem(AUTH_SESSION_KEY, JSON.stringify(refreshedSession));
          await storage.setItem('salbeau_user_profile', JSON.stringify(updatedProfile));
        }
      } catch (e) {
        if (e?.name !== 'AbortError') {
          console.warn('Session verification error:', e);
        }
      }
    };

    verifySession();
    return () => { isMounted = false; };
  }, []);

  // Hydrate favorites from PostgreSQL on mount or user change
  useEffect(() => {
    const loadFavorites = async () => {
      const userId = userProfile?.id || ('u_' + (userProfile?.phone || '').replace(/\D/g, '')) || 'guest_user';
      try {
        const { data: favData } = await supabase
          .from('favorites')
          .select('product_id')
          .eq('user_id', userId);

        if (favData && favData.length > 0 && products.length > 0) {
          const favIds = new Set(favData.map(f => f.product_id));
          const matched = products.filter(p => favIds.has(p.id));
          setFavorites(matched);
        }
      } catch (err) {
        captureAppError({
          category: 'API_FAILURE',
          severity: ERROR_SEVERITY.LOW,
          message: err?.message || 'Failed to load favorites',
          screen: 'wishlist',
          module: 'AppContext',
          functionality: 'loadFavorites',
          error: err
        });
      }
    };

    if (products.length > 0) {
      loadFavorites();
    }
  }, [userProfile?.id, userProfile?.phone, products.length]);

  // In-memory cache for ultra-fast OTP verification (0ms)
  const profileCacheRef = useRef(new Map());
  const pendingPrefetchRef = useRef(new Map());

  // Non-blocking prefetch of user profile to eliminate OTP verification delay
  const prefetchUserProfile = (phoneNumber) => {
    const cleanPhone = (phoneNumber || userProfile?.phone || '').trim();
    if (!cleanPhone) return;
    const cleanDigits = cleanPhone.replace(/\D/g, '');
    if (!cleanDigits) return;

    if (profileCacheRef.current.has(cleanDigits) || pendingPrefetchRef.current.has(cleanDigits)) {
      return;
    }

    const prefetchPromise = (async () => {
      try {
        const last10Digits = cleanDigits.slice(-10);
        const candidateIds = [`u_${cleanDigits}`, `u_91${last10Digits}`, `u_${last10Digits}`];

        let data = null;
        // 1. Direct primary key lookup using candidate IDs
        const { data: idMatches } = await supabase
          .from('users')
          .select('*')
          .in('id', candidateIds)
          .limit(1);

        if (idMatches && idMatches.length > 0) {
          data = idMatches[0];
        }

        // 2. Fallback query by phone variants if not matched by ID
        if (!data) {
          const res = await supabase
            .from('users')
            .select('*')
            .or(`phone.eq.${cleanPhone},phone.ilike.%${last10Digits}%`)
            .limit(1);
          if (res.data && res.data.length > 0) {
            data = res.data[0];
          }
        }

        if (data && (data.name || data.role)) {
          let meta = {};
          if (data.business_name) {
            try {
              meta = JSON.parse(data.business_name);
            } catch (e) { }
          }

          const city = data.city || meta.city || '';
          const state = data.state || meta.state || '';
          const pincode = data.pincode || meta.pincode || '';
          const email = data.email || meta.email || '';

          const isProfileComplete = Boolean(pincode && city && state && (data.name || '').trim().length >= 2);
          const cleanBizName = (data.business_name && !data.business_name.startsWith('{'))
            ? data.business_name
            : (data.role !== 'general' ? `${data.name || 'Professional'} Studio` : '');

          const vStatus = (data.verification_status || (data.role === 'general' ? 'approved' : 'not_submitted')).toLowerCase().trim();
          const isApprovedStatus = vStatus === 'verified' || vStatus === 'approved';
          const isVerified = isApprovedStatus && Boolean(data.b2b_verified === true || data.b2b_verified === 'true' || vStatus === 'verified');

          const loadedProfile = {
            ...userProfile,
            id: data.id,
            name: data.name || userProfile?.name || 'Customer',
            phone: data.phone || cleanPhone,
            email: email,
            pincode: pincode,
            city: city,
            state: state,
            role: data.role || userRole || 'general',
            businessName: cleanBizName,
            address: isProfileComplete ? `${city}, ${state} - ${pincode}` : (data.address || ''),
            isProfileComplete: isProfileComplete,
            verificationStatus: vStatus,
            b2bVerified: isVerified,
            verificationSubmittedAt: data.verification_submitted_at || null,
            verificationApprovedAt: data.verification_approved_at || null,
            verificationRejectedAt: data.verification_rejected_at || null,
            verifiedBy: data.verified_by || null,
            rejectionReason: data.rejection_reason || null,
          };
          profileCacheRef.current.set(cleanDigits, { isComplete: isProfileComplete, profile: loadedProfile });
          return { isComplete: isProfileComplete, profile: loadedProfile };
        }

        profileCacheRef.current.set(cleanDigits, { isComplete: false, profile: null });
        return { isComplete: false, profile: null };
      } catch (err) {
        profileCacheRef.current.set(cleanDigits, { isComplete: false, profile: null });
        return { isComplete: false, profile: null };
      } finally {
        pendingPrefetchRef.current.delete(cleanDigits);
      }
    })();

    pendingPrefetchRef.current.set(cleanDigits, prefetchPromise);
  };

  // Instant (0ms from cache) or ultra-fast profile check for OTP screen
  const checkUserExistingProfile = async (phoneNumber) => {
    const cleanPhone = (phoneNumber || userProfile?.phone || '').trim();
    if (!cleanPhone) return false;
    const cleanDigits = cleanPhone.replace(/\D/g, '');
    if (!cleanDigits) return false;

    const commitSession = (profile) => {
      setUserProfile(profile);
      if (profile.role) setUserRole(profile.role);
      const userAddr = [
        {
          id: `addr_${profile.id || cleanDigits}`,
          label: 'Home',
          name: profile.name,
          phone: profile.phone || cleanPhone,
          text: profile.address || `${profile.name}'s Address`,
          isDefault: true
        }
      ];
      setAddresses(userAddr);

      const sessionData = {
        userId: profile.id || `u_${cleanDigits}`,
        phone: profile.phone || cleanPhone,
        role: profile.role || 'general',
        isProfileComplete: profile.isProfileComplete || false,
        profile: profile,
        addresses: userAddr,
        token: `sess_${Date.now()}_${cleanDigits}`,
        authenticatedAt: new Date().toISOString()
      };
      storage.setItem(AUTH_SESSION_KEY, JSON.stringify(sessionData));
      storage.setItem('salbeau_user_profile', JSON.stringify(profile));
    };

    // 1. Instant return from cache (0ms delay)
    if (profileCacheRef.current.has(cleanDigits)) {
      const cached = profileCacheRef.current.get(cleanDigits);
      if (cached && cached.profile) {
        commitSession(cached.profile);
        return cached.isComplete;
      }
      return false;
    }

    // 2. Await in-flight prefetch with strict 1000ms timeout
    if (pendingPrefetchRef.current.has(cleanDigits)) {
      try {
        const inFlight = pendingPrefetchRef.current.get(cleanDigits);
        const timeout = new Promise((resolve) => setTimeout(() => resolve({ isComplete: false, profile: null }), 1000));
        const result = await Promise.race([inFlight, timeout]);
        if (result && result.profile) {
          commitSession(result.profile);
          return result.isComplete;
        }
        return false;
      } catch (e) {
        return false;
      }
    }

    // 3. Fast fallback with strict 1000ms timeout
    try {
      prefetchUserProfile(cleanPhone);
      const inFlight = pendingPrefetchRef.current.get(cleanDigits);
      if (inFlight) {
        const timeout = new Promise((resolve) => setTimeout(() => resolve({ isComplete: false, profile: null }), 1000));
        const result = await Promise.race([inFlight, timeout]);
        if (result && result.profile) {
          commitSession(result.profile);
          return result.isComplete;
        }
      }
    } catch (e) { }

    return false;
  };

  // Lookup all registered user accounts by phone number
  const lookupUserAccountsByPhone = async (phoneNumber) => {
    const raw = (phoneNumber || userProfile?.phone || '').trim();
    if (!raw) return { isRegistered: false, accounts: [] };
    const cleanDigits = raw.replace(/\D/g, '');
    const last10Digits = cleanDigits.slice(-10);
    if (last10Digits.length !== 10) return { isRegistered: false, accounts: [] };

    const formattedPhone = `+91 ${last10Digits.slice(0, 5)} ${last10Digits.slice(5)}`;

    try {
      let rows = [];
      if (IS_POSTGRES_API_MODE) {
        const pgRes = await apiRequest(`/api/auth/lookup?phone=${encodeURIComponent(last10Digits)}`);
        rows = Array.isArray(pgRes?.accounts) ? pgRes.accounts : [];
      } else {
        const candidateIds = [`u_${cleanDigits}`, `u_91${last10Digits}`, `u_${last10Digits}`];

        // Query database for all user rows matching this phone
        const { data, error } = await supabase
          .from('users')
          .select('*')
          .or(`phone.eq.${formattedPhone},phone.ilike.%${last10Digits}%,id.in.(${candidateIds.map(id => `"${id}"`).join(',')})`);

        if (error) {
          console.warn('lookupUserAccountsByPhone db note:', error.message);
        }
        rows = Array.isArray(data) ? data : [];
      }
      const validAccountsMap = new Map();

      rows.forEach(r => {
        if (!r) return;
        const role = (r.role || 'general').toLowerCase().trim();
        const hasName = r.name && r.name.trim().length >= 2;
        const isComplete = Boolean(r.is_profile_complete || r.isProfileComplete || hasName);

        if (isComplete || hasName || r.b2b_verified || r.business_name || (r.phone && r.id)) {
          const profile = {
            id: r.id || `u_${last10Digits}`,
            name: r.name || (r.business_name ? r.business_name : 'User'),
            phone: r.phone || formattedPhone,
            email: r.email || '',
            pincode: r.pincode || '',
            city: r.city || '',
            state: r.state || '',
            role: role,
            businessName: r.business_name || (role !== 'general' ? `${r.name || 'Professional'} Studio` : ''),
            address: r.address || `${r.city || ''}, ${r.state || ''} - ${r.pincode || ''}`.trim(),
            isProfileComplete: true,
            verificationStatus: (r.verification_status || (role === 'general' ? 'approved' : 'not_submitted')).toLowerCase().trim(),
            b2bVerified: Boolean(r.b2b_verified === true || r.b2b_verified === 'true')
          };

          if (!validAccountsMap.has(role)) {
            validAccountsMap.set(role, profile);
          }
        }
      });

      let accounts = Array.from(validAccountsMap.values());

      // Fallback check in b2b_verifications if not found in users table
      if (accounts.length === 0) {
        try {
          const { data: b2bRows } = await supabase
            .from('b2b_verifications')
            .select('*')
            .or(`phone.eq.${formattedPhone},phone.ilike.%${last10Digits}%`)
            .limit(1);

          if (Array.isArray(b2bRows) && b2bRows.length > 0) {
            const b = b2bRows[0];
            const bRole = (b.role || 'salon').toLowerCase().trim();
            accounts.push({
              id: b.user_id || `u_${last10Digits}`,
              name: b.name || b.professional_name || 'B2B Partner',
              phone: b.phone || formattedPhone,
              email: b.email || '',
              role: bRole,
              businessName: b.business_name || '',
              verificationStatus: (b.verification_status || 'submitted').toLowerCase().trim(),
              b2bVerified: Boolean(b.b2b_verified),
              isProfileComplete: true
            });
          }
        } catch (_) { }
      }

      return {
        isRegistered: accounts.length > 0,
        accounts
      };
    } catch (e) {
      console.warn('lookupUserAccountsByPhone exception:', e);
      return { isRegistered: false, accounts: [] };
    }
  };

  // Sign in directly with a verified user account and navigate to dashboard
  const loginWithAccount = async (account) => {
    if (!account) return;
    const cleanDigits = (account.phone || '').replace(/\D/g, '').slice(-10);
    const formattedPhone = `+91 ${cleanDigits.slice(0, 5)} ${cleanDigits.slice(5)}`;

    const fullProfile = {
      ...account,
      phone: formattedPhone,
      isProfileComplete: true
    };

    setUserProfile(fullProfile);
    if (account.role) {
      setUserRole(account.role);
    }

    const primaryAddress = {
      id: `addr_${account.id || cleanDigits}`,
      label: 'Home',
      name: account.name || 'User',
      phone: formattedPhone,
      text: account.address || `${account.city || ''}, ${account.state || ''} - ${account.pincode || ''}`.trim() || 'Home Address',
      isDefault: true,
    };
    setAddresses([primaryAddress]);

    const sessionData = {
      userId: account.id || `u_${cleanDigits}`,
      phone: formattedPhone,
      role: account.role || 'general',
      isProfileComplete: true,
      profile: fullProfile,
      addresses: [primaryAddress],
      token: `sess_${Date.now()}_${cleanDigits}`,
      authenticatedAt: new Date().toISOString()
    };

    try {
      await storage.setItem(AUTH_SESSION_KEY, JSON.stringify(sessionData));
      await storage.setItem('salbeau_user_profile', JSON.stringify(fullProfile));
    } catch (_) { }

    if (triggerLoginWelcomeNotification) {
      triggerLoginWelcomeNotification(fullProfile);
    }

    // Direct dashboard navigation based on role & strict B2B verification status
    const effectiveRole = (account.role || 'general').toLowerCase();
    if (isB2BRole(effectiveRole)) {
      if (isUserB2BVerified(fullProfile)) {
        setCurrentScreen('home');
      } else {
        setCurrentScreen('b2b_verification');
      }
    } else {
      setCurrentScreen('home');
    }

    return fullProfile;
  };

  // Set verified phone for brand new user registration
  const setVerifiedPhoneForRegistration = (phoneNumber) => {
    const cleanDigits = (phoneNumber || '').replace(/\D/g, '').slice(-10);
    const formattedPhone = `+91 ${cleanDigits.slice(0, 5)} ${cleanDigits.slice(5)}`;

    setUserProfile(prev => ({
      ...prev,
      phone: formattedPhone,
      isPhoneVerified: true,
      isProfileComplete: false
    }));
  };

  // Save completed user profile to PostgreSQL and context, with persistent session
  const saveUserProfile = async (profileInput = {}) => {
    const fullName = (profileInput.fullName || profileInput.name || profileInput.ownerName || userProfile?.name || '').trim();
    const email = (profileInput.email ?? userProfile?.email ?? '').trim();
    const pincode = (profileInput.pincode ?? userProfile?.pincode ?? '').trim();
    const city = (profileInput.city ?? userProfile?.city ?? '').trim();
    const state = (profileInput.state ?? userProfile?.state ?? '').trim();
    const address = (profileInput.address ?? userProfile?.address ?? '').trim();
    const businessName = (profileInput.businessName ?? profileInput.business_name ?? userProfile?.businessName ?? '').trim();
    const businessType = profileInput.businessType ?? userProfile?.businessType ?? '';
    const specializations = Array.isArray(profileInput.specializations) ? profileInput.specializations : (userProfile?.specializations || []);
    const experience = profileInput.experience ?? userProfile?.experience ?? '';
    const gstNumber = (profileInput.gstNumber ?? profileInput.gstin ?? userProfile?.gstNumber ?? '').trim();
    const effectiveRole = profileInput.role || userRole || 'general';

    const cleanPhone = (profileInput.phone || userProfile?.phone || '').trim();
    const cleanDigits = cleanPhone.replace(/\D/g, '');
    const userId = userProfile?.id || (cleanDigits ? `u_${cleanDigits}` : `u_${Date.now()}`);
    const fullAddress = address || (city ? `${city}, ${state}${pincode ? ` - ${pincode}` : ''}` : '');

    const isB2B = isB2BRole(effectiveRole);
    const initialStatus = isB2B ? (userProfile?.verificationStatus || 'not_submitted') : 'approved';
    const isB2BVer = isB2B ? Boolean(userProfile?.b2bVerified) : false;

    const updatedProfile = {
      ...userProfile,
      ...profileInput,
      id: userId,
      name: fullName,
      phone: cleanPhone,
      email: email,
      pincode: pincode,
      city: city,
      state: state,
      address: fullAddress,
      businessName: businessName,
      business_name: businessName,
      businessType: businessType,
      specializations: specializations,
      experience: experience,
      gstNumber: gstNumber,
      role: effectiveRole,
      isPhoneVerified: Boolean(userProfile?.isPhoneVerified || profileInput.isPhoneVerified),
      isProfileComplete: true,
      verificationStatus: initialStatus,
      b2bVerified: isB2BVer
    };

    setUserProfile(updatedProfile);
    setUserRole(effectiveRole);

    // Warm cache immediately so any subsequent checks are 0ms
    if (cleanDigits) {
      profileCacheRef.current.set(cleanDigits, { isComplete: true, profile: updatedProfile });
    }

    // Update primary delivery address
    const primaryAddress = {
      id: `addr_${userId}`,
      label: 'Home',
      name: fullName,
      phone: cleanPhone,
      text: fullAddress,
      isDefault: true,
    };
    setAddresses([primaryAddress]);

    // Persist authenticated session
    const sessionData = {
      userId,
      phone: cleanPhone,
      role: effectiveRole,
      isProfileComplete: true,
      profile: updatedProfile,
      addresses: [primaryAddress],
      token: `sess_${Date.now()}_${cleanDigits}`,
      authenticatedAt: new Date().toISOString()
    };
    storage.setItem(AUTH_SESSION_KEY, JSON.stringify(sessionData));
    storage.setItem('salbeau_user_profile', JSON.stringify(updatedProfile));

    // Sync to Next.js + PostgreSQL API when enabled
    if (IS_POSTGRES_API_MODE) {
      try {
        const authRes = await apiRequest('/api/auth/session', {
          method: 'POST',
          body: {
            phone: cleanDigits,
            name: fullName,
            email,
            role: effectiveRole,
            businessName: effectiveRole !== 'general' ? (businessName || `${fullName} Studio`) : '',
            businessType,
            specializations,
            experience,
            gstNo: gstNumber,
            city,
            state,
            pincode,
            address: fullAddress,
          }
        });
        if (authRes?.token) {
          storage.setItem(API_JWT_STORAGE_KEY, authRes.token);
        }
        if (authRes?.user?.id) {
          const syncedProfile = {
            ...updatedProfile,
            id: authRes.user.id,
            userCode: authRes.user.userCode || updatedProfile.userCode,
            b2bVerified: Boolean(authRes.user.b2bVerified),
            verificationStatus: authRes.user.verificationStatus || updatedProfile.verificationStatus,
          };
          setUserProfile(syncedProfile);
          storage.setItem('salbeau_user_profile', JSON.stringify(syncedProfile));
          return syncedProfile;
        }
      } catch (err) {
        console.warn('PostgreSQL profile sync note:', err?.message || err);
      }
      return updatedProfile;
    }

    // Sync to PostgreSQL cleanly without stuffing JSON into business_name
    try {
      const cleanBizName = effectiveRole !== 'general' ? (businessName || `${fullName} Studio`) : null;

      const userPayload = {
        id: userId,
        name: fullName,
        full_name: fullName,
        phone: cleanPhone,
        email: email,
        pincode: pincode,
        city: city,
        state: state,
        role: effectiveRole,
        business_name: cleanBizName,
        branch: city ? `${city} Branch` : '',
        verification_status: initialStatus,
        b2b_verified: isB2BVer,
        cancellation_count: consecutiveCancels || 0,
        last_active: new Date().toISOString()
      };

      const { error: upsertErr } = await supabase.from('users').upsert(userPayload);
      if (upsertErr) {
        // Fallback for legacy DB schema before migration is applied
        const { error: fallbackErr } = await supabase.from('users').upsert({
          id: userId,
          name: fullName,
          phone: cleanPhone,
          role: effectiveRole,
          business_name: cleanBizName,
          branch: city ? `${city} Branch` : '',
          verification_status: initialStatus,
          cancellation_count: consecutiveCancels || 0,
          last_active: new Date().toISOString()
        });
        if (fallbackErr) {
          console.warn('Fallback user profile save error:', fallbackErr);
        }
      }
    } catch (err) {
      console.warn('Error saving user profile to PostgreSQL:', err);
    }

    return updatedProfile;
  };

  // Complete logout: clears all stored session, state, and caches immediately
  const logout = async () => {
    const prevUserId = userProfile?.id;
    const prevPhone = userProfile?.phone;

    profileCacheRef.current.clear();
    pendingPrefetchRef.current.clear();

    setPendingNotificationDeepLink(null);
    setSelectedOrderIdForDetails(null);
    setRecentlyViewedIds([]);
    setNavigationHistory(['login']);

    setUserProfile(EMPTY_USER_PROFILE);
    setUserRole('general');
    setAddresses([]);
    setCart([]);
    setOrders([]);
    setFavorites([]);
    currentScreenRef.current = 'login';
    _setCurrentScreen('login');

    // Clear persistent storage and FCM token in background without blocking UI navigation
    Promise.allSettled([
      clearFCMToken(prevUserId, prevPhone),
      storage.removeItem(AUTH_SESSION_KEY),
      storage.removeItem('salbeau_user_profile'),
      storage.removeItem('salbeau_cart'),
      storage.removeItem('salbeau_cache_cart'),
      storage.removeItem('salbeau_cache_orders'),
      storage.removeItem('salbeau_cache_favorites'),
      storage.removeItem('salbeau_cache_recently_viewed'),
      storage.removeItem('salbeau_pending_deep_link'),
    ]).catch(() => {});

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(AUTH_SESSION_KEY);
        window.localStorage.removeItem('salbeau_user_profile');
        window.localStorage.removeItem('salbeau_cart');
        window.localStorage.removeItem('salbeau_cache_orders');
        window.localStorage.removeItem('salbeau_cache_favorites');
        window.localStorage.removeItem('salbeau_cache_recently_viewed');
        window.localStorage.removeItem('salbeau_pending_deep_link');
      }
    } catch (_) { }
  };

  const isB2BVerified = useMemo(() => {
    return isUserB2BVerified(userProfile);
  }, [userProfile]);

  const effectivePricingRole = useMemo(() => {
    return getEffectivePricingRole(userProfile);
  }, [userProfile]);

  // Automatically re-fetch catalog with/without B2B pricing whenever verification status changes
  // so approved B2B users immediately see B2B prices without restarting or re-registering,
  // and unverified/pending/rejected/expired users never have B2B prices in state or API responses.
  const prevB2BVerifiedRef = useRef(isB2BVerified);
  useEffect(() => {
    const prev = prevB2BVerifiedRef.current;
    prevB2BVerifiedRef.current = isB2BVerified;
    // Only re-fetch when B2B verification status actually changes (avoid duplicate cold-start fetch)
    if (prev === isB2BVerified) return;

    let cancelled = false;
    (async () => {
      try {
        const query = isB2BVerified
          ? supabase.from('products').select('*').order('created_at', { ascending: false })
          : supabase.from('products').select('id,name,brand_id,brand_name,category,subcategory,sub_category,variant_type,product_type,product_family,description,how_to_use,barcode,sku,mrp,general_price,image,images,shades,quantity_tiers,additional_info,specifications,key_points,benefits,highlights,ingredients,search_keywords,search_aliases,enabled,status,rating,review_count,is_trending,trending_priority,is_featured,featured_priority,is_bestseller,bestseller_priority,is_recent,recent_priority,is_top_recommendation,recommendation_priority,published_at,created_at,show_in_new_arrivals,sort_order,display_order,channel_visibility,b2b_enabled,b2c_enabled,purchase_options').order('created_at', { ascending: false });

        const { data } = await query;
        if (cancelled || !Array.isArray(data)) return;
        const effRole = isB2BVerified ? (userProfile?.role || 'general') : 'general';
        const mapped = data
          .map(mapProductFromDb)
          .filter(Boolean)
          .map(p => sanitizeProductPricingForRole(p, effRole));
        mapped.sort((a, b) => (Number(a.sort_order ?? a.display_order ?? a.priority) || 99999) - (Number(b.sort_order ?? b.display_order ?? b.priority) || 99999));
        setProducts(mapped);
        const slimMapped = mapped.slice(0, 100).map(({ additionalInfo, specifications, ingredients, ...rest }) => rest);
        setCachedData('salbeau_cache_products', slimMapped);
      } catch (err) {
        console.warn('Reactive catalog pricing refresh notice:', err?.message || err);
      }
    })();

    return () => { cancelled = true; };
  }, [isB2BVerified, userProfile?.role]);

  const getRolePrice = useCallback((product, role = userRole, selectedShade = null, quantity = 1) => {
    // Critical B2B Pricing Rule: Professional prices unlock ONLY when verification_status === 'approved' AND b2b_verified === true
    const effectiveRole = (isB2BRole(role) && !isUserB2BVerified(userProfile)) ? 'general' : role;
    return calculateDynamicPrice(product, effectiveRole, selectedShade, quantity, pricingRules);
  }, [userRole, userProfile, pricingRules]);

  const getApplicableTier = (product, role = userRole, quantity = 1, selectedShade = null) => {
    const effectiveRole = (isB2BRole(role) && !isUserB2BVerified(userProfile)) ? 'general' : role;
    return getApplicableTierForRole(product, effectiveRole, quantity, selectedShade);
  };

  const loadUserB2BVerification = useCallback(async (userId = userProfile?.id) => {
    if (!userId || !isB2BRole(userRole || userProfile?.role)) return null;
    try {
      const rec = await fetchUserVerificationRecord(supabase, userId, userProfile?.phone);
      if (rec) {
        setUserVerificationRecord(rec);
        const recStatus = rec.verification_status ? String(rec.verification_status).toLowerCase().trim() : null;
        setUserProfile(prev => ({
          ...prev,
          ...(recStatus ? {
            verificationStatus: recStatus,
            b2bVerified: (recStatus === 'approved' || recStatus === 'verified') && Boolean(rec.b2b_verified)
          } : {}),
          rejectionReason: rec.rejection_reason || prev?.rejectionReason || null,
          requestedDocuments: Array.isArray(rec.requested_documents) ? rec.requested_documents : (prev?.requestedDocuments || [])
        }));
        return rec;
      }
    } catch (e) {
      captureAppError({
        category: 'B2B_VERIFICATION_SYNC',
        severity: ERROR_SEVERITY.MEDIUM,
        message: e?.message || 'Error loading user verification record',
        screen: 'verification_status',
        module: 'AppContext',
        functionality: 'loadUserB2BVerification',
        error: e
      });
      console.warn('Error loading user verification record:', e);
    }
    return null;
  }, [userProfile?.id, userProfile?.verificationStatus, userRole]);

  const submitUserB2BVerification = useCallback(async (formData, documents = [], isResubmission = false) => {
    const cleanDigits = (userProfile?.phone || '').replace(/\D/g, '');
    const userId = userProfile?.id || ('u_' + cleanDigits);
    setIsVerificationSubmitting(true);
    try {
      const res = await apiSubmitB2BVerification(supabase, {
        userId,
        role: userRole || userProfile?.role || 'salon',
        ...formData,
        documents,
        isResubmission
      });

      if (res?.success) {
        setUserVerificationRecord(res.verification);
        const updatedProfile = {
          ...userProfile,
          role: userRole || userProfile?.role || 'salon',
          verificationStatus: 'submitted',
          b2bVerified: false,
          verificationSubmittedAt: new Date().toISOString(),
          businessName: formData.businessName || userProfile?.businessName || ''
        };
        setUserProfile(updatedProfile);
        try {
          await storage.setItem('salbeau_user_profile', JSON.stringify(updatedProfile));
        } catch (_) { }
        return res;
      }
      throw new Error('Failed to submit verification');
    } finally {
      setIsVerificationSubmitting(false);
    }
  }, [userProfile, userRole]);

  // Load verification record whenever user logs in or profile hydrates
  useEffect(() => {
    if (userProfile?.id && isB2BRole(userRole || userProfile?.role)) {
      loadUserB2BVerification(userProfile.id);
    }
  }, [userProfile?.id, userRole, loadUserB2BVerification]);

  const activeBrands = useMemo(() => {
    return brands.filter(b => Boolean(b.enabled));
  }, [brands]);

  const activeProductFamilies = useMemo(() => {
    const enabledBrandNames = new Set();
    const disabledBrandIds = new Set();
    const disabledBrandNames = new Set();
    if (brands && brands.length > 0) {
      for (const b of brands) {
        const isEn = b.enabled !== false && b.enabled !== 'false' && b.enabled !== 0;
        const normName = (b.name || '').trim().toLowerCase();
        if (isEn && normName) {
          enabledBrandNames.add(normName);
        }
      }
      for (const b of brands) {
        const isEn = b.enabled !== false && b.enabled !== 'false' && b.enabled !== 0;
        if (!isEn) {
          const normName = (b.name || '').trim().toLowerCase();
          if (!enabledBrandNames.has(normName)) {
            if (b.id) disabledBrandIds.add(String(b.id));
            if (normName) disabledBrandNames.add(normName);
          }
        }
      }
    }
    const seenIds = new Set();
    const seenBarcodes = new Set();
    return products.filter(p => {
      if (!p || !p.id) return false;
      const pid = String(p.id);
      if (seenIds.has(pid)) return false;
      const bc = (p.barcode || '').trim();
      if (bc && seenBarcodes.has(bc)) return false;

      if (p.enabled === false) return false;
      const st = (p.status || p.additionalInfo?.status || '').toLowerCase();
      if (['draft', 'unpublished', 'archived', 'inactive', 'disabled', 'hidden'].includes(st)) return false;
      if (p.brandId && disabledBrandIds.has(String(p.brandId))) return false;
      const pBrandNorm = (p.brandName || p.brand || '').trim().toLowerCase();
      if (pBrandNorm && disabledBrandNames.has(pBrandNorm)) return false;
      if (!isProductVisibleInChannel(p, effectivePricingRole)) return false;

      seenIds.add(pid);
      if (bc) seenBarcodes.add(bc);
      return true;
    });
  }, [products, brands, effectivePricingRole]);

  // Standard unified catalog products (1 card per product with interactive shade chips, Purplle style)
  // Each product has 1 card with shade chips instead of exploding into duplicate cards
  // Nykaa-style sellable catalog:
  // Every sellable variant appears as an individual product card
  // (e.g. 10 shades = 10 cards with variant image, shade name, 4-tier role prices, discount %).
  // Standalone products (0 variants) remain as 1 card.
  const activeProducts = useMemo(() => {
    return flattenToSellableNykaaCatalog(activeProductFamilies);
  }, [activeProductFamilies]);

  const addToCart = useCallback((product, quantity = 1, shade = null, purchaseOption = null) => {
    triggerLightHaptic();
    const isVarChild = Boolean(product?.isVariantChild);
    const parentProduct = (isVarChild && product.parentProduct) ? product.parentProduct : product;
    const effectiveShade = shade || (isVarChild ? (product.variantData || {
      id: product.realVariantId,
      name: product.variantName,
      title: product.variantTitle,
      hexColor: product.hexColor,
      image: product.image,
      imageUrl: product.imageUrl,
      mrp: product.mrp,
      salonPrice: product.salonPrice,
      artistPrice: product.artistPrice,
      beauticianPrice: product.beauticianPrice,
      barcode: product.barcode,
      sku: product.sku
    }) : null);

    const cartItemId = getCartKey(parentProduct.id, effectiveShade, purchaseOption);

    setCart(prev => {
      const existing = prev.find(item => item.id === cartItemId);
      if (existing) {
        return prev.map(item =>
          item.id === cartItemId ? { ...item, quantity: item.quantity + quantity } : item
        );
      }
      return [
        ...prev,
        {
          id: cartItemId,
          product: parentProduct,
          quantity,
          shade: effectiveShade,
          variantId: effectiveShade?.name || effectiveShade?.id || null,
          purchaseOption: purchaseOption || null,
          optionPrice: purchaseOption?.effectivePrice ?? null
        }
      ];
    });
  }, []);

  const removeFromCart = useCallback((cartItemId) => {
    triggerLightHaptic();
    setCart(prev => prev.filter(item => {
      const isMatch = item.id === cartItemId || String(item.product?.id) === String(cartItemId) || String(item.productId) === String(cartItemId);
      return !isMatch;
    }));
  }, []);

  const updateCartQuantity = useCallback((cartItemId, quantity) => {
    if (quantity <= 0) {
      removeFromCart(cartItemId);
      return;
    }
    triggerLightHaptic();
    setCart(prev => prev.map(item => {
      const isMatch = item.id === cartItemId || String(item.product?.id) === String(cartItemId) || String(item.productId) === String(cartItemId);
      return isMatch ? { ...item, quantity } : item;
    }));
  }, [removeFromCart]);

  const clearCart = async () => {
    setCart([]);
    const userId = userProfile?.id || ('u_' + (userProfile?.phone || '').replace(/\D/g, '')) || 'guest_user';
    try {
      await supabase.from('abandoned_carts').update({
        status: 'cleared',
        items: [],
        cart_value: 0,
        item_count: 0,
        updated_at: new Date().toISOString()
      }).eq('id', `cart_${userId}`).eq('status', 'abandoned');
    } catch (e) { }
  };

  // Task 4: Real-time Abandoned Cart Sync to PostgreSQL
  useEffect(() => {
    const syncAbandonedCart = async () => {
      const userId = userProfile?.id || ('u_' + (userProfile?.phone || '').replace(/\D/g, '')) || 'guest_user';
      if (!userId) return;
      const cartId = `cart_${userId}`;

      if (cart.length > 0) {
        const itemsData = cart.map(item => {
          const unitPrice = getCartItemUnitPrice(item);
          const qty = Number(item.quantity || 1);
          const resolvedImage =
            item.shade?.image ||
            (Array.isArray(item.shade?.images) && item.shade.images[0]) ||
            item.product?.image ||
            (Array.isArray(item.product?.images) && item.product.images[0]) ||
            '';
          const resolvedMrp = Number(item.shade?.mrp || item.shade?.priceOverride || item.product?.mrp || unitPrice || 0);
          return {
            id: item.product?.id || item.productId || '',
            productId: item.product?.id || item.productId || '',
            name: item.product?.name || item.name || 'Cosmetics Item',
            brand: item.product?.brandName || item.product?.brand || '',
            category: item.product?.category || '',
            subcategory: item.product?.subcategory || '',
            sku: item.shade?.sku || item.product?.sku || '',
            barcode: item.shade?.barcode || item.product?.barcode || '',
            size: item.product?.size || '',
            netQty: item.product?.netQty || '',
            image: resolvedImage,
            shade: item.shade || null,
            purchaseOption: item.purchaseOption || null,
            quantity: qty,
            mrp: resolvedMrp,
            unitPrice,
            totalPrice: unitPrice * qty
          };
        });

        try {
          await supabase.from('abandoned_carts').upsert({
            id: cartId,
            user_id: userId,
            user_name: userProfile?.name || 'Customer',
            phone: userProfile?.phone || '',
            user_role: effectivePricingRole || userRole || 'general',
            items: itemsData,
            cart_value: cartSubtotal,
            item_count: cart.reduce((s, i) => s + i.quantity, 0),
            status: 'abandoned',
            updated_at: new Date().toISOString()
          });
        } catch (e) {
          console.warn('Error syncing abandoned cart:', e);
        }
      }
    };

    const timer = setTimeout(syncAbandonedCart, 1500);
    return () => clearTimeout(timer);
  }, [cart, userProfile?.id, userProfile?.phone, userProfile?.name, userRole, effectivePricingRole, cartSubtotal, getCartItemUnitPrice]);

  const isFavorite = useCallback((productId) => {
    if (!productId) return false;
    return favorites.some(item => item.id === productId);
  }, [favorites]);

  const toggleFavorite = async (product) => {
    if (!product || !product.id) return false;
    triggerLightHaptic();
    const exists = favorites.some(item => item.id === product.id);
    const userId = userProfile?.id || ('u_' + (userProfile?.phone || '').replace(/\D/g, '')) || 'guest_user';
    const favId = `fav_${userId}_${product.id}`;

    if (exists) {
      setFavorites(prev => prev.filter(item => item.id !== product.id));
      try {
        await supabase.from('favorites').delete().eq('user_id', userId).eq('product_id', product.id);
      } catch (err) {
        captureAppError({
          category: 'API_FAILURE',
          severity: ERROR_SEVERITY.LOW,
          message: err?.message || 'Failed to load favorites',
          screen: 'wishlist',
          module: 'AppContext',
          functionality: 'loadFavorites',
          error: err
        });
      }
      return false;
    } else {
      setFavorites(prev => {
        if (prev.some(item => item.id === product.id)) return prev;
        return [product, ...prev];
      });
      try {
        await supabase.from('favorites').upsert({
          id: favId,
          user_id: userId,
          product_id: product.id
        });
      } catch (err) {
        captureAppError({
          category: 'API_FAILURE',
          severity: ERROR_SEVERITY.LOW,
          message: err?.message || 'Failed to load favorites',
          screen: 'wishlist',
          module: 'AppContext',
          functionality: 'loadFavorites',
          error: err
        });
      }
      return true;
    }
  };

  const removeFromFavorites = async (productId) => {
    if (!productId) return;
    setFavorites(prev => prev.filter(item => item.id !== productId));
    const userId = userProfile?.id || ('u_' + (userProfile?.phone || '').replace(/\D/g, '')) || 'guest_user';
    try {
      await supabase.from('favorites').delete().eq('user_id', userId).eq('product_id', productId);
    } catch (e) { }
  };

  const clearFavorites = async () => {
    setFavorites([]);
    const userId = userProfile?.id || ('u_' + (userProfile?.phone || '').replace(/\D/g, '')) || 'guest_user';
    try {
      await supabase.from('favorites').delete().eq('user_id', userId);
    } catch (e) { }
  };

  const getCartItemUnitPrice = useCallback((item) => {
    if (!item || !item.product) return 0;
    const qty = Number(item.quantity || 1);
    if (item.purchaseOption) {
      const liveOpts = getVisiblePurchaseOptionsForUser(item.product, effectivePricingRole);
      const matchedOpt = liveOpts.find(
        o => o.id === item.purchaseOption.id ||
          (o.optionType === item.purchaseOption.optionType && o.optionName === item.purchaseOption.optionName)
      );
      if (matchedOpt && Number(matchedOpt.effectivePrice) > 0) {
        return Number(matchedOpt.effectivePrice);
      }
      const fallbackOptPrice = effectivePricingRole === 'general'
        ? Number(item.purchaseOption.b2cPrice ?? item.purchaseOption.price ?? 0)
        : Number(item.purchaseOption.b2bPrice ?? item.purchaseOption.effectivePrice ?? item.purchaseOption.b2cPrice ?? 0);
      if (fallbackOptPrice > 0) return fallbackOptPrice;
    }
    return getRolePrice(item.product, effectivePricingRole, item.shade, qty);
  }, [effectivePricingRole, getRolePrice]);

  const cartSubtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + getCartItemUnitPrice(item) * item.quantity, 0);
  }, [cart, getCartItemUnitPrice]);

  // Task 1: Generate Order ID in exact DDMMYYYY-CC-OOOOO format with IST server/database time
  const inFlightPlaceOrderRef = useRef(null);
  const placeOrder = async ({
    deliveryType,
    address,
    addressDetails = null,
    branch,
    notes,
    deliveryInstructions,
    paymentMethod = 'upi',
    deliveryFee = 0,
    deliveryBreakdown = null,
    distanceKm = null
  }) => {
    if (inFlightPlaceOrderRef.current) {
      return inFlightPlaceOrderRef.current;
    }

    const orderPromise = (async () => {
      const now = new Date();
      const finalInstructions = (deliveryInstructions || notes || '').trim();
      const cleanPayMethod = String(paymentMethod || 'upi').toLowerCase().trim();
      const cleanPayStatus = cleanPayMethod === 'upi' ? 'pending_verification' : 'pending';
      const computedDeliveryFee = Number(deliveryFee) || 0;
      const finalTotalAmount = Number(cartSubtotal) + computedDeliveryFee;

      const newOrderId = await generateSalbeauOrderId({
        customerPhone: userProfile.phone,
        customerOrdersCount: orders.filter(o => o.phone === userProfile.phone).length,
        existingOrders: orders,
        supabaseClient: supabase,
        creationDate: now
      });

      const orderItems = cart.map(item => {
        const unitsPerPack = Math.max(1, Number(item.purchaseOption?.quantityIncluded || 1));
        const qty = Math.max(1, Number(item.quantity || 1));
        return {
          product: item.product,
          quantity: qty,
          quantityIncluded: unitsPerPack,
          totalUnits: qty * unitsPerPack,
          shade: item.shade || null,
          purchaseOption: item.purchaseOption || null,
          unitPrice: getCartItemUnitPrice(item),
          status: 'placed'
        };
      });

      const resolvedAddrObj = addressDetails || addresses.find(a => a.isDefault) || addresses[0] || null;
      const shippingAddressPayload = resolvedAddrObj ? {
        label: resolvedAddrObj.label || 'Home',
        name: resolvedAddrObj.name || userProfile.name || 'Customer',
        phone: resolvedAddrObj.phone || userProfile.phone || '',
        houseNo: resolvedAddrObj.houseNo || '',
        streetArea: resolvedAddrObj.streetArea || '',
        landmark: resolvedAddrObj.landmark || '',
        city: resolvedAddrObj.city || '',
        state: resolvedAddrObj.state || '',
        pincode: resolvedAddrObj.pincode || '',
        country: resolvedAddrObj.country || 'India',
        text: resolvedAddrObj.text || address || userProfile.address || '',
      } : null;

      const formattedOrder = {
        id: newOrderId,
        userName: shippingAddressPayload?.name || userProfile.name || 'Customer',
        phone: shippingAddressPayload?.phone || userProfile.phone || '',
        avatar: '',
        itemDescription: orderItems.map(i => `${i.product?.name || 'Item'}${i.shade ? ` - ${i.shade.name}` : ''}${i.purchaseOption?.optionName ? ` [${i.purchaseOption.optionName}]` : ''} (x${i.quantity})`).join(', ') || 'Cosmetics Package',
        userRole: userRole === 'salon' ? 'Salon Owner' : userRole === 'artist' ? 'Makeup Artist' : userRole === 'beautician' ? 'Beautician' : 'General Retail',
        branch: branch || selectedBranch || '',
        deliveryType: deliveryType || 'delivery',
        deliveryAddress: address || shippingAddressPayload?.text || userProfile.address || '',
        shippingAddress: shippingAddressPayload,
        deliveryInstructions: finalInstructions,
        totalAmount: finalTotalAmount,
        deliveryFee: computedDeliveryFee,
        deliveryBreakdown,
        distanceKm: distanceKm !== null && distanceKm !== undefined ? Number(distanceKm) : null,
        paymentMethod: cleanPayMethod,
        paymentStatus: cleanPayStatus,
        status: 'placed',
        rejectionReason: '',
        placedAt: now.toLocaleString(),
        date: now.toISOString(),
        items: orderItems
      };

      setOrders(prev => {
        const next = [formattedOrder, ...prev];
        setCachedData('salbeau_cache_orders', next);
        return next;
      });

      try {
        if (IS_POSTGRES_API_MODE) {
          const res = await apiRequest('/api/orders', {
            method: 'POST',
            body: {
              customerName: String(formattedOrder.userName || 'Customer').trim() || 'Customer',
              customerPhone: String(formattedOrder.phone || userProfile?.phone || '0000000000').trim(),
              deliveryAddress: String(formattedOrder.deliveryAddress || 'Store Pickup / Address').trim(),
              shippingAddress: shippingAddressPayload || undefined,
              paymentMethod: cleanPayMethod === 'upi' ? 'upi' : 'cod',
              upiReference: formattedOrder.upiReference || '',
              items: orderItems
                .filter(i => i.product?.id || i.productId)
                .map(i => ({
                  productId: String(i.product?.id || i.productId),
                  shadeId: i.shade?.id ? String(i.shade.id) : undefined,
                  quantity: Math.max(1, Math.round(Number(i.quantity) || 1)),
                }))
            }
          });
          const srvOrder = res?.order || {};
          const syncedOrder = {
            ...formattedOrder,
            id: srvOrder.order_number || srvOrder.id || formattedOrder.id,
            dbId: srvOrder.id || formattedOrder.id,
            orderNumber: srvOrder.order_number || formattedOrder.id,
            subtotal: Number(srvOrder.subtotal ?? cartSubtotal),
            deliveryFee: Number(srvOrder.delivery_fee ?? formattedOrder.deliveryFee),
            totalAmount: Number(srvOrder.total_amount ?? formattedOrder.totalAmount),
          };
          setOrders(prev => {
            const next = [syncedOrder, ...prev.filter(o => o.id !== formattedOrder.id && o.id !== syncedOrder.id)];
            setCachedData('salbeau_cache_orders', next);
            return next;
          });
          setCart([]);
          storage.removeItem('salbeau_cache_cart').catch(() => {});
          return syncedOrder;
        }

        const orderPayload = {
          id: newOrderId,
          user_id: userProfile?.id || ('u_' + (userProfile?.phone || '').replace(/\D/g, '').slice(-10)) || null,
          user_name: formattedOrder.userName,
          phone: formattedOrder.phone,
          avatar: formattedOrder.avatar,
          item_description: formattedOrder.itemDescription,
          user_role: formattedOrder.userRole,
          branch: formattedOrder.branch,
          delivery_type: formattedOrder.deliveryType,
          delivery_address: formattedOrder.deliveryAddress,
          delivery_instructions: finalInstructions,
          total_amount: formattedOrder.totalAmount,
          distance_km: formattedOrder.distanceKm,
          payment_method: cleanPayMethod,
          payment_status: cleanPayStatus,
          status: 'placed',
          placed_at: formattedOrder.placedAt,
          date: formattedOrder.date,
          items: formattedOrder.items
        };

        const { error: insErr } = await supabase.from('orders').insert(orderPayload);
        if (insErr) {
          // Fallback for legacy DB schema before migration is applied
          const { delivery_instructions, payment_method, payment_status, distance_km, ...fallbackOrder } = orderPayload;
          const { error: fallbackErr } = await supabase.from('orders').insert(fallbackOrder);
          if (fallbackErr) {
            captureAppError({
              category: 'ORDER_PERSISTENCE',
              severity: ERROR_SEVERITY.CRITICAL,
              message: fallbackErr?.message || 'Fallback order insert failed',
              screen: 'checkout',
              module: 'AppContext',
              functionality: 'placeOrder',
              error: fallbackErr
            });
            console.error('Error writing order to PostgreSQL:', fallbackErr);
          }
        }
      } catch (e) {
        captureAppError({
          category: 'ORDER_PERSISTENCE',
          severity: ERROR_SEVERITY.CRITICAL,
          message: e?.message || 'Order insert failed',
          screen: 'checkout',
          module: 'AppContext',
          functionality: 'placeOrder',
          error: e
        });
        console.error('Error writing order to PostgreSQL:', e);
      }

      // Mark abandoned cart as Converted in background so Checkout API returns immediately (<1s)
      if (!IS_POSTGRES_API_MODE) {
        const userId = userProfile?.id || ('u_' + (userProfile?.phone || '').replace(/\D/g, '')) || 'guest_user';
        Promise.resolve(
          supabase.from('abandoned_carts').upsert({
            id: `cart_${userId}`,
            user_id: userId,
            user_name: userProfile?.name || 'Customer',
            phone: userProfile?.phone || '',
            user_role: userRole || 'general',
            items: orderItems,
            cart_value: cartSubtotal,
            item_count: cart.reduce((s, i) => s + i.quantity, 0),
            status: 'converted',
            order_id: newOrderId,
            converted_at: now.toISOString(),
            updated_at: now.toISOString()
          })
        ).catch((e) => {
          console.warn('Error updating converted abandoned cart in PostgreSQL:', e);
        });
      }

      setCart([]);
      storage.removeItem('salbeau_cache_cart').catch(() => {});

      // Trigger Mobile System Tray Notification for Order Placed
      displayLocalNotification(
        'Order Placed Successfully! 🎉',
        `Your makeup order #${newOrderId} for ₹${Number(formattedOrder.totalAmount || 0).toLocaleString('en-IN')} has been placed. We are preparing your beauty essentials!`,
        { orderId: newOrderId, screen: 'order_details', eventType: 'order_placed' }
      ).catch(() => { });

      // Save notification to backend database in background without blocking Checkout API (<1s)
      supabase.from('notifications').insert([{
        id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        user_id: userId,
        target: 'customer',
        title: 'Order Placed Successfully! 🎉',
        message: `Your makeup order #${newOrderId} for ₹${Number(formattedOrder.totalAmount || 0).toLocaleString('en-IN')} has been placed.`,
        type: 'order_status',
        data: { orderId: newOrderId, orderNumber: newOrderId, eventType: 'order_placed' },
        is_read: false,
        created_at: now.toISOString()
      }]).catch(() => { });

      return formattedOrder;
    })();

    inFlightPlaceOrderRef.current = orderPromise;
    try {
      return await orderPromise;
    } finally {
      inFlightPlaceOrderRef.current = null;
    }
  };

  // Task 2: 60-Minute Edit & Cancel Window with Server/Database Verification
  const cancelSpecificOrderItem = async (orderId, itemIndex) => {
    const targetOrder = orders.find(o => o.id === orderId);
    if (!targetOrder || !targetOrder.items || !targetOrder.items[itemIndex]) return { success: false, reason: 'Order or item not found' };

    const targetItem = targetOrder.items[itemIndex];
    if (targetItem.status === 'delivered' || targetItem.status === 'rejected') {
      return { success: false, reason: 'Delivered or rejected items cannot be cancelled' };
    }

    // Enforce 60-Minute Grace Window with Database-level validation
    let orderDateMs = new Date(targetOrder.date || targetOrder.placedAt).getTime();
    try {
      const { data: dbOrder } = await supabase.from('orders').select('date, status').eq('id', orderId).single();
      if (dbOrder && dbOrder.date) {
        orderDateMs = new Date(dbOrder.date).getTime();
      }
    } catch (e) { }

    const elapsedMs = Date.now() - orderDateMs;
    const isWithin60MinWindow = !isNaN(orderDateMs) && elapsedMs <= 60 * 60 * 1000;

    if (!isWithin60MinWindow) {
      return { success: false, reason: '60-minute cancellation grace window has expired. Modifications are no longer permitted.' };
    }

    const updatedItems = [...targetOrder.items];
    updatedItems[itemIndex] = {
      ...updatedItems[itemIndex],
      status: 'cancelled'
    };

    const newOverallStatus = computeOverallOrderStatus(updatedItems, targetOrder.status);
    setConsecutiveCancels(prev => prev + 1);

    const updatedFields = {
      items: updatedItems,
      status: newOverallStatus
    };

    setOrders(prev => prev.map(o => (o.id === orderId ? { ...o, ...updatedFields } : o)));

    try {
      const { error: dbError } = await supabase.from('orders').update({
        items: updatedItems,
        status: newOverallStatus
      }).eq('id', orderId);
      if (dbError) throw dbError;
    } catch (e) {
      console.warn('Error cancelling item in PostgreSQL:', e);
      return { success: false, reason: e.message || 'Database error while cancelling item' };
    }

    return { success: true };
  };

  const requestCancelOrder = (orderId) => {
    if (consecutiveCancels + 1 >= 3) {
      setPendingCancelOrderId(orderId);
      setShowCancelWarningModal(true);
    } else {
      executeCancelOrder(orderId);
    }
  };

  const executeCancelOrder = async (orderId) => {
    const targetOrder = orders.find(o => o.id === orderId);
    if (!targetOrder) return { success: false, reason: 'Order not found' };

    // Enforce 60-Minute Grace Window with Database-level validation
    let orderDateMs = new Date(targetOrder.date || targetOrder.placedAt).getTime();
    try {
      const { data: dbOrder } = await supabase.from('orders').select('date, status').eq('id', orderId).single();
      if (dbOrder && dbOrder.date) {
        orderDateMs = new Date(dbOrder.date).getTime();
      }
    } catch (e) { }

    const elapsedMs = Date.now() - orderDateMs;
    const isWithin60MinWindow = !isNaN(orderDateMs) && elapsedMs <= 60 * 60 * 1000;

    if (!isWithin60MinWindow) {
      return { success: false, reason: '60-minute cancellation grace window has expired. Order can no longer be cancelled.' };
    }

    const updatedItems = (targetOrder?.items || []).map(i => ({ ...i, status: 'cancelled' }));

    setOrders(prev => prev.map(o => (o.id === orderId ? { ...o, status: 'cancelled', items: updatedItems } : o)));
    setConsecutiveCancels(prev => prev + 1);
    setShowCancelWarningModal(false);
    setPendingCancelOrderId(null);

    try {
      const { error: dbError } = await supabase.from('orders').update({ status: 'cancelled', items: updatedItems }).eq('id', orderId);
      if (dbError) throw dbError;

      // Deliver directly to Android / iOS System Notification Tray
      displayLocalNotification(
        'Order Cancelled',
        `Your makeup order #${String(orderId).slice(-6)} has been cancelled.`,
        { orderId, screen: 'orders', eventType: 'cancelled' }
      ).catch(() => { });
    } catch (e) {
      console.warn('Error cancelling order in PostgreSQL:', e);
      return { success: false, reason: e.message || 'Database error while cancelling order' };
    }

    return { success: true };
  };

  // Task 2: Edit Order Details (Address / Branch / Items / Mobile / Delivery Instructions) within 60-minute window
  const editOrder = async (orderId, { deliveryAddress, branch, items, phone, mobileNumber, deliveryInstructions }) => {
    const targetOrder = orders.find(o => o.id === orderId);
    if (!targetOrder) return { success: false, reason: 'Order not found' };

    let orderDateMs = new Date(targetOrder.date || targetOrder.placedAt).getTime();
    try {
      const { data: dbOrder } = await supabase.from('orders').select('date, status').eq('id', orderId).single();
      if (dbOrder && dbOrder.date) {
        orderDateMs = new Date(dbOrder.date).getTime();
      }
    } catch (e) { }

    const elapsedMs = Date.now() - orderDateMs;
    if (isNaN(orderDateMs) || elapsedMs > 60 * 60 * 1000) {
      return { success: false, reason: '60-minute edit window has expired. Changes can no longer be saved.' };
    }

    const cleanPhone = phone !== undefined ? phone : mobileNumber;
    const updatedFields = {
      ...(deliveryAddress !== undefined ? { deliveryAddress } : {}),
      ...(branch !== undefined ? { branch } : {}),
      ...(items !== undefined ? { items } : {}),
      ...(cleanPhone !== undefined ? { phone: cleanPhone, mobileNumber: cleanPhone } : {}),
      ...(deliveryInstructions !== undefined ? { deliveryInstructions } : {})
    };

    setOrders(prev => prev.map(o => (o.id === orderId ? { ...o, ...updatedFields } : o)));

    try {
      const dbPayload = {
        ...(deliveryAddress !== undefined ? { delivery_address: deliveryAddress } : {}),
        ...(branch !== undefined ? { branch } : {}),
        ...(items !== undefined ? { items } : {}),
        ...(cleanPhone !== undefined ? { phone: cleanPhone } : {}),
        ...(deliveryInstructions !== undefined ? { delivery_instructions: deliveryInstructions } : {})
      };
      let { error: dbError } = await supabase.from('orders').update(dbPayload).eq('id', orderId);
      if (dbError && dbPayload.delivery_instructions) {
        const { delivery_instructions, ...fallbackPayload } = dbPayload;
        const res = await supabase.from('orders').update(fallbackPayload).eq('id', orderId);
        dbError = res.error;
      }
      if (dbError) throw dbError;
    } catch (e) {
      console.warn('Error updating order in PostgreSQL:', e);
      return { success: false, reason: e.message || 'Database error while editing order' };
    }

    return { success: true };
  };

  const reorderOrderItems = (order) => {
    if (!order || !order.items || order.items.length === 0) return;
    for (const item of order.items) {
      if (item.product) {
        addToCart(item.product, item.quantity || 1, item.selectedShade || null);
      }
    }
    setCurrentScreen('cart');
  };

  const setProtectedScreen = useCallback((targetScreen) => {
    const isCustomerLoggedIn = Boolean(userProfile?.phone && (userProfile?.isProfileComplete || userProfile?.name));
    if (isCustomerLoggedIn && (targetScreen === 'splash' || targetScreen === 'onboarding' || targetScreen === 'login' || targetScreen === 'otp')) {
      if (isB2BRole(userRole || userProfile?.role) && (!userProfile?.verificationStatus || userProfile?.verificationStatus === 'not_submitted')) {
        setCurrentScreen('b2b_verification');
        return;
      }
      setCurrentScreen('home');
      return;
    }
    setCurrentScreen(targetScreen);
  }, [userProfile?.phone, userProfile?.isProfileComplete, userProfile?.name, userProfile?.verificationStatus, userRole]);

  const recentlyViewedProducts = useMemo(() => {
    if (!Array.isArray(recentlyViewedIds) || recentlyViewedIds.length === 0) return [];
    const byId = new Map();
    for (const p of (activeProducts || [])) {
      if (p && p.id != null) byId.set(String(p.id), p);
    }
    return recentlyViewedIds
      .map(id => byId.get(String(id)) || byId.get(String(id).split('__')[0]))
      .filter(Boolean);
  }, [recentlyViewedIds, activeProducts]);

  const contextValue = useMemo(() => ({
    currentUpiOrder,
    setCurrentUpiOrder,
    currentScreen,
    previousScreen,
    navigationHistory,
    navigateTo,
    goBack,
    resolvePostLoginDeepLink,
    setCurrentScreen: setProtectedScreen,
    userRole,
    setUserRole,
    userProfile,
    setUserProfile,
    addresses,
    setAddresses,
    addAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
    brands,
    activeBrands,
    categories,
    subcategories,
    leafCategories,
    products,
    activeProducts,
    selectedBranch,
    setSelectedBranch,
    branches,
    activeBranch,
    selectedProduct,
    setSelectedProduct,
    recentlyViewedProducts,
    selectedShade,
    setSelectedShade,
    selectedCategory,
    setSelectedCategory,
    selectedSubcategory,
    setSelectedSubcategory,
    selectedBrand,
    setSelectedBrand,
    searchQuery,
    setSearchQuery,
    globalSearchQuery,
    setGlobalSearchQuery,
    cart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    cartSubtotal,
    favorites,
    isFavorite,
    toggleFavorite,
    removeFromFavorites,
    clearFavorites,
    orders,
    placeOrder,
    requestCancelOrder,
    executeCancelOrder,
    editOrder,
    reorderOrderItems,
    cancelSpecificOrderItem,
    showCancelWarningModal,
    setShowCancelWarningModal,
    pendingCancelOrderId,
    getRolePrice,
    getCartItemUnitPrice,
    getApplicableTier,
    isB2BVerified,
    effectivePricingRole,
    userVerificationRecord,
    isVerificationSubmitting,
    submitUserB2BVerification,
    loadUserB2BVerification,
    pricingRules,
    setPricingRules,
    homeSectionVisibility,
    allCategoryImage,
    searchFilterMode,
    setSearchFilterMode,
    recommendationConfig,
    setRecommendationConfig,
    prefetchUserProfile,
    checkUserExistingProfile,
    lookupUserAccountsByPhone,
    loginWithAccount,
    setVerifiedPhoneForRegistration,
    saveUserProfile,
    staffProfile,
    setStaffProfile,
    refreshCatalog: fetchCatalog,
    logout,
    isRestoringSession,
    isCatalogLoading,
    productSalesCounts,
    homeBanners,
    activeBanners,
    bannersByLayer,
    activeBogoOffers,
    bogoDiscountSummary,
    allBanners,
    getCategoryBanner,
    getSubcategoryBanner,
    setHomeBanners,
    notifications,
    unreadNotificationsCount,
    orderStatusNotification,
    setOrderStatusNotification,
    dismissOrderStatusNotification,
    triggerLoginWelcomeNotification,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    fetchNotifications,
    refreshNotifications: fetchNotifications,
    selectedOrderIdForDetails,
    setSelectedOrderIdForDetails,
    fetchUserOrders,
    refreshOrders: fetchUserOrders,
    shadeSheetState,
    openShadeSheet,
    closeShadeSheet,
    rememberSelectedShade,
    storeSettings,
    setStoreSettings,
    refreshStoreSettings: fetchStoreSettings,
    getDeliveryFee,
  }), [
    currentUpiOrder,
    currentScreen,
    previousScreen,
    navigationHistory,
    navigateTo,
    goBack,
    resolvePostLoginDeepLink,
    setProtectedScreen,
    userRole,
    userProfile,
    addresses,
    addAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
    brands,
    activeBrands,
    categories,
    subcategories,
    leafCategories,
    products,
    activeProducts,
    selectedBranch,
    selectedProduct,
    recentlyViewedProducts,
    selectedShade,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    searchQuery,
    globalSearchQuery,
    cart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    cartSubtotal,
    favorites,
    isFavorite,
    toggleFavorite,
    removeFromFavorites,
    clearFavorites,
    orders,
    placeOrder,
    requestCancelOrder,
    executeCancelOrder,
    editOrder,
    reorderOrderItems,
    cancelSpecificOrderItem,
    showCancelWarningModal,
    pendingCancelOrderId,
    getRolePrice,
    getCartItemUnitPrice,
    getApplicableTier,
    isB2BVerified,
    effectivePricingRole,
    userVerificationRecord,
    isVerificationSubmitting,
    submitUserB2BVerification,
    loadUserB2BVerification,
    pricingRules,
    homeSectionVisibility,
    allCategoryImage,
    searchFilterMode,
    setSearchFilterMode,
    recommendationConfig,
    prefetchUserProfile,
    checkUserExistingProfile,
    lookupUserAccountsByPhone,
    loginWithAccount,
    setVerifiedPhoneForRegistration,
    saveUserProfile,
    staffProfile,
    fetchCatalog,
    logout,
    isRestoringSession,
    isCatalogLoading,
    productSalesCounts,
    homeBanners,
    activeBanners,
    bannersByLayer,
    activeBogoOffers,
    bogoDiscountSummary,
    allBanners,
    getCategoryBanner,
    getSubcategoryBanner,
    setHomeBanners,
    notifications,
    unreadNotificationsCount,
    orderStatusNotification,
    dismissOrderStatusNotification,
    triggerLoginWelcomeNotification,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    fetchNotifications,
    selectedOrderIdForDetails,
    fetchUserOrders,
    shadeSheetState,
    openShadeSheet,
    closeShadeSheet,
    rememberSelectedShade,
    storeSettings,
    fetchStoreSettings,
    getDeliveryFee,
  ]);


















  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
