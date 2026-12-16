import { cleanProductDisplayName, resolveShadeDisplayName } from '../../utils/productDisplayNameUtils';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  Dimensions,
  StyleSheet,
  StatusBar,
  Platform
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { getProductTiersForRole } from '../../utils/quantityTiersUtils';
import { isB2BRole } from '../../utils/b2bVerificationService';
import { getSafeImageUri, getSafeImageSource } from '../../utils/imageUtils';
import { ProgressiveProductImage } from '../../components/common/ProgressiveProductImage';
import { getCartKey, getSafeProductShadesList } from '../../utils/cartKeyUtils';
import { getVisiblePurchaseOptionsForUser } from '../../utils/purchaseOptionsUtils';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

/**
 * Salbeau Redesigned Product Detail Page (PDP)
 * 
 * Hierarchy matching Nykaa & Purplle Beauty Standards:
 * 1. Top navigation with Back, Share, Search, & Cart (with badge)
 * 2. Large product image carousel with discount badge & bottom-center pagination dots
 * 3. Product title and description with bold black typography
 * 4. Price and rating layout (Selling price, strikethrough MRP, green discount tag)
 * 5. Compact horizontal shade selector with rounded-square swatches & "All Shades >" trigger
 * 6. Non-sticky in-flow purchase bar with Multi-Quantity stepper, Add to Bag, and Wishlist
 * 7. "More Products from [Brand]" horizontal carousel
 * 8. Quantity discount tiers
 */
export const ProductDetailScreen = () => {
  const {
    selectedProduct,
    setSelectedProduct,
    activeProducts = [],
    userRole,
    userProfile,
    isB2BVerified,
    effectivePricingRole,
    getRolePrice,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    cart = [],
    setCurrentScreen,
    previousScreen,
    goBack,
    isFavorite,
    toggleFavorite,
    selectedShade: contextSelectedShade,
    setSelectedShade: setContextSelectedShade,
    openShadeSheet,
    rememberSelectedShade,
    lastSelectedShades = {},
    products = []
  } = useApp();

  // Resolve true parent product from live catalog (single source of truth)
  const effectiveProduct = useMemo(() => {
    const baseProd = (selectedProduct?.isVariantChild && selectedProduct?.parentProduct)
      ? selectedProduct.parentProduct
      : (selectedProduct || {});
    if (!baseProd?.id || !Array.isArray(products) || products.length === 0) return baseProd;
    return products.find(p => String(p.id) === String(baseProd.id)) || baseProd;
  }, [selectedProduct, products]);

  // Extract all active, valid shades from parent
  const allSubProducts = useMemo(() => {
    return getSafeProductShadesList(effectiveProduct);
  }, [effectiveProduct]);

  // Distinguish pure color shades vs sizes/variants
  const { shadeList, variantList } = useMemo(() => {
    const sList = [];
    const vList = [];

    allSubProducts.forEach(item => {
      const hasHex = Boolean(item.hexColor && String(item.hexColor).trim().length > 0);
      const attrs = item.attributes || {};
      const hasShadeAttr = Boolean(
        attrs['Shade / Colour'] ||
        attrs['Shade'] ||
        attrs['Color'] ||
        attrs['Shade Code']
      );
      const hasSizeAttr = Boolean(
        attrs['Size'] ||
        attrs['Volume'] ||
        attrs['Net Quantity'] ||
        attrs['Pack']
      );

      if (hasSizeAttr && !hasHex && !hasShadeAttr) {
        vList.push(item);
      } else {
        sList.push(item);
      }
    });

    return { shadeList: sList, variantList: vList };
  }, [allSubProducts]);

  // Track product ID to prevent shade reset on incidental re-renders
  const activeProductIdRef = useRef(effectiveProduct?.id);

  // Robust shade resolver matching Nykaa specification
  const resolveInitialShade = useCallback(() => {
    if (!allSubProducts || allSubProducts.length === 0) return null;

    // 1. Clicked variant child from navigation
    if (selectedProduct?.isVariantChild && selectedProduct?.variantData) {
      const match = allSubProducts.find(s =>
        (s.id && selectedProduct.variantData.id && String(s.id) === String(selectedProduct.variantData.id)) ||
        (s.name && selectedProduct.variantData.name && s.name.toLowerCase() === selectedProduct.variantData.name.toLowerCase())
      );
      if (match) return match;
    }

    // 2. Remembered shade for this product from AppContext
    const remembered = lastSelectedShades?.[effectiveProduct?.id];
    if (remembered) {
      const match = allSubProducts.find(s =>
        (s.id && remembered.id && String(s.id) === String(remembered.id)) ||
        (s.name && remembered.name && s.name.toLowerCase() === remembered.name.toLowerCase())
      );
      if (match) return match;
    }

    // 3. Context selected shade
    if (contextSelectedShade) {
      const match = allSubProducts.find(s =>
        (s.id && contextSelectedShade.id && String(s.id) === String(contextSelectedShade.id)) ||
        (s.name && contextSelectedShade.name && s.name.toLowerCase() === contextSelectedShade.name.toLowerCase())
      );
      if (match) return match;
    }

    // 4. Default to first available shade
    return allSubProducts[0] || null;
  }, [selectedProduct, effectiveProduct?.id, allSubProducts, lastSelectedShades, contextSelectedShade]);

  // Active shade state
  const [selectedShade, setSelectedShade] = useState(resolveInitialShade);
  // Flexible purchase options (Single Piece, Pack, Box, Carton, Bundle, Combo, etc.)
  const visiblePurchaseOptions = useMemo(() => {
    const target = effectiveProduct || selectedProduct;
    return getVisiblePurchaseOptionsForUser(target, effectivePricingRole);
  }, [effectiveProduct, selectedProduct, effectivePricingRole]);
  const [selectedPurchaseOption, setSelectedPurchaseOption] = useState(() => visiblePurchaseOptions[0] || null);
  // Quantity selector state for multi-product addition
  const [selectedQty, setSelectedQty] = useState(() => Math.max(1, visiblePurchaseOptions[0]?.minPurchaseQty || 1));

  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const galleryScrollRef = useRef(null);
  const [addedToastMessage, setAddedToastMessage] = useState(null);

  // Sync selected shade when switching products OR when a specific shade is clicked from Home/Listing
  useEffect(() => {
    if (activeProductIdRef.current !== effectiveProduct?.id) {
      activeProductIdRef.current = effectiveProduct?.id;
      const initial = resolveInitialShade();
      setSelectedShade(initial);
      const firstOpt = visiblePurchaseOptions[0] || null;
      setSelectedPurchaseOption(firstOpt);
      setSelectedQty(Math.max(1, firstOpt?.minPurchaseQty || 1));
    } else if (contextSelectedShade && allSubProducts.length > 0) {
      const matched = allSubProducts.find(s =>
        (s.id && contextSelectedShade.id && String(s.id) === String(contextSelectedShade.id)) ||
        (s.name && contextSelectedShade.name && s.name.toLowerCase() === contextSelectedShade.name.toLowerCase())
      );
      if (matched && matched !== selectedShade) {
        setSelectedShade(matched);
      }
    } else if (selectedPurchaseOption && visiblePurchaseOptions.length > 0) {
      // Keep selectedPurchaseOption synced with live catalog price/unit updates
      const liveOpt = visiblePurchaseOptions.find(
        o => o.id === selectedPurchaseOption.id ||
          (o.optionType === selectedPurchaseOption.optionType && o.optionName === selectedPurchaseOption.optionName)
      );
      if (liveOpt && (
        liveOpt.effectivePrice !== selectedPurchaseOption.effectivePrice ||
        liveOpt.quantityIncluded !== selectedPurchaseOption.quantityIncluded
      )) {
        setSelectedPurchaseOption(liveOpt);
      }
    }
  }, [effectiveProduct?.id, resolveInitialShade, visiblePurchaseOptions, selectedPurchaseOption]);

  // Toast auto-dismiss
  useEffect(() => {
    if (addedToastMessage) {
      const timer = setTimeout(() => setAddedToastMessage(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [addedToastMessage]);

  const handleSelectSubProduct = (item) => {
    if (!item) return;
    setSelectedShade(item);
    if (setContextSelectedShade) setContextSelectedShade(item);
    if (rememberSelectedShade && effectiveProduct?.id) {
      rememberSelectedShade(effectiveProduct.id, item);
    }
  };

  // Compile high-res gallery images: variant images first, then parent images
  const productImages = useMemo(() => {
    const list = [];
    if (selectedShade?.images && Array.isArray(selectedShade.images) && selectedShade.images.length > 0) {
      selectedShade.images.forEach(img => {
        const safe = getSafeImageUri(img);
        if (safe && !list.includes(safe)) list.push(safe);
      });
    }
    const shadeImg = selectedShade?.imageUrl || selectedShade?.image || selectedShade?.image_url;
    if (shadeImg) {
      const safe = getSafeImageUri(shadeImg);
      if (safe && !list.includes(safe)) list.push(safe);
    }
    if (effectiveProduct?.images && effectiveProduct.images.length > 0) {
      effectiveProduct.images.forEach(img => {
        const safe = getSafeImageUri(img);
        if (safe && !list.includes(safe)) list.push(safe);
      });
    } else if (effectiveProduct?.image) {
      const safe = getSafeImageUri(effectiveProduct.image);
      if (safe && !list.includes(safe)) list.push(safe);
    }
    if (list.length === 0) {
      list.push('');
    }
    return list;
  }, [effectiveProduct, selectedShade]);

  useEffect(() => {
    setCurrentImageIndex(0);
    if (galleryScrollRef.current) {
      galleryScrollRef.current.scrollTo({ x: 0, animated: false });
    }
  }, [selectedProduct?.id, selectedShade?.id, selectedShade?.name]);

  const brandName = selectedProduct?.brandName || selectedProduct?.brand || 'Lakmé';
  const brandProducts = useMemo(() => {
    if (!selectedProduct?.id || !activeProducts || activeProducts.length === 0) return [];
    const bLower = (brandName || '').trim().toLowerCase();
    const sameBrand = activeProducts.filter(p => {
      const b = (p.brandName || p.brand || '').trim().toLowerCase();
      return b === bLower && p.id !== selectedProduct?.id;
    });
    if (sameBrand.length > 0) return sameBrand.slice(0, 10);
    // Fallback: other popular products in the catalog
    return activeProducts.filter(p => p.id !== selectedProduct?.id).slice(0, 8);
  }, [selectedProduct?.id, brandName, activeProducts]);

  // Display only: Product Name – Variant Name (Strict Nykaa Specification)
  const fullTitle = useMemo(() => {
    if (!selectedProduct) return '';
    const parentName = (selectedProduct.name || selectedProduct.title || '').trim();
    const variantName = (
      resolveShadeDisplayName(selectedShade) ||
      resolveShadeDisplayName(selectedProduct.variantName || selectedProduct.variant || '') ||
      selectedProduct.size ||
      ''
    ).trim();

    if (variantName && variantName.toLowerCase() !== parentName.toLowerCase()) {
      return `${parentName} – ${variantName}`;
    }
    return parentName;
  }, [selectedProduct, selectedShade]);

  if (!selectedProduct) {
    return (
      <View className="flex-1 bg-white items-center justify-center p-6">
        <Text className="text-sm font-bold text-[#171717] mb-2">No product selected.</Text>
        <TouchableOpacity
          onPress={() => setCurrentScreen('category')}
          className="bg-[#D81B60] px-5 py-2.5 rounded-xl shadow-xs"
        >
          <Text className="text-xs font-bold text-white">Return to Browse</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Cart information for the CURRENTLY selected shade & purchase option
  const cartItemId = getCartKey(effectiveProduct?.id || selectedProduct?.id, selectedShade, selectedPurchaseOption);
  const cartItem = (cart || []).find(c => c.id === cartItemId);
  const cartQty = cartItem ? cartItem.quantity : 0;
  const cartBadgeCount = (cart || []).reduce((sum, item) => sum + (item.quantity || 0), 0);

  // Dynamic pricing (respects selectedPurchaseOption effectivePrice when present)
  const currentRolePrice = selectedPurchaseOption && Number(selectedPurchaseOption.effectivePrice) > 0
    ? Number(selectedPurchaseOption.effectivePrice)
    : (typeof getRolePrice === 'function'
      ? getRolePrice(selectedProduct, userRole, selectedShade, selectedQty)
      : (Number(selectedProduct?.generalPrice || selectedProduct?.mrp) || 0));
  const rawShadeMrp = selectedShade?.mrp ?? selectedShade?.priceOverride ?? selectedShade?.price_override ?? selectedShade?.price ?? selectedProduct?.mrp;
  const packUnitsMultiplier = Math.max(1, Number(selectedPurchaseOption?.quantityIncluded || 1));
  const scaledSingleMrp = Number(rawShadeMrp || selectedProduct?.mrp || 0) * packUnitsMultiplier;
  const displayMrp = scaledSingleMrp > currentRolePrice ? scaledSingleMrp : currentRolePrice;
  const hasDiscount = displayMrp > currentRolePrice;
  const savings = hasDiscount ? displayMrp - currentRolePrice : 0;
  const discountPercent = (hasDiscount && displayMrp > 0) ? Math.round((savings / displayMrp) * 100) : 0;

  // Add to Cart Action: Adds selectedQty units of the active shade and purchase option
  const handleAddToCart = () => {
    if (!selectedProduct) return;
    const targetProd = effectiveProduct || selectedProduct;
    if (addToCart) {
      addToCart(targetProd, selectedQty, selectedShade, selectedPurchaseOption);
    }
    const shadeTitle = selectedShade?.name || selectedShade?.title || '';
    const optTitle = selectedPurchaseOption?.optionName ? ` [${selectedPurchaseOption.optionName}]` : '';
    setAddedToastMessage(`Added ${selectedQty}x ${targetProd.name || 'Product'}${shadeTitle ? ` (${shadeTitle})` : ''}${optTitle} to bag! ✨`);
    if (rememberSelectedShade && targetProd?.id && selectedShade) {
      rememberSelectedShade(targetProd.id, selectedShade);
    }
  };

  const isLiked = isFavorite && selectedProduct?.id ? isFavorite(selectedProduct.id) : false;

  return (
    <View className="flex-1 bg-white">
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* ───────────────────────────────────────────────────────────────── */}
      {/* 1. TOP NAVIGATION BAR */}
      {/* ───────────────────────────────────────────────────────────────── */}
      <View className="px-4 py-2.5 bg-white border-b border-[#F0F0F0] flex-row justify-between items-center z-30">
        {/* Back Button */}
        <TouchableOpacity
          onPress={() => {
            if (typeof goBack === 'function') {
              goBack();
            } else if (previousScreen && previousScreen !== 'product' && previousScreen !== 'product_detail') {
              setCurrentScreen(previousScreen);
            } else {
              setCurrentScreen('category');
            }
          }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.7}
          className="p-1"
        >
          <Ionicons name="arrow-back" size={24} color="#171717" />
        </TouchableOpacity>

        {/* Right Action Icons: Share, Search, & Cart */}
        <View className="flex-row items-center gap-4">
          <TouchableOpacity
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            activeOpacity={0.7}
            className="p-1"
          >
            <Ionicons name="share-social-outline" size={21} color="#171717" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setCurrentScreen('search')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            activeOpacity={0.7}
            className="p-1"
          >
            <Ionicons name="search-outline" size={21} color="#171717" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setCurrentScreen('cart')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            activeOpacity={0.7}
            className="p-1 relative"
          >
            <Ionicons name="bag-handle-outline" size={21} color="#171717" />
            {cartBadgeCount > 0 && (
              <View className="absolute -top-1 -right-1.5 bg-[#D81B60] min-w-[15px] h-[15px] px-1 rounded-full items-center justify-center border border-white">
                <Text className="text-white text-[7.5px] font-black">
                  {cartBadgeCount > 9 ? '9+' : cartBadgeCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* ───────────────────────────────────────────────────────────────── */}
      {/* SCROLLABLE PDP BODY */}
      {/* ───────────────────────────────────────────────────────────────── */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContainer}
        className="flex-1 bg-white"
      >
        {/* 2. LARGE PRODUCT IMAGE CAROUSEL */}
        <View className="relative bg-transparent border-b border-[#F5F5F5] items-center">
          {/* Top-Left Discount Badge */}
          {discountPercent > 0 && (
            <View className="absolute top-3.5 left-4 z-20 bg-[#16834A] px-2.5 py-1 rounded-md shadow-xs">
              <Text className="text-white text-[10px] font-black uppercase tracking-wider">
                {discountPercent}% Off
              </Text>
            </View>
          )}

          {/* Horizontal Swipeable Images */}
          <ScrollView
            ref={galleryScrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => {
              const offsetX = e.nativeEvent.contentOffset.x;
              const idx = Math.round(offsetX / SCREEN_WIDTH);
              setCurrentImageIndex(idx);
            }}
            className="w-full bg-transparent"
          >
            {productImages.map((imgUri, idx) => (
              <View
                key={idx}
                style={{ width: SCREEN_WIDTH, height: 350 }}
                className="items-center justify-center bg-transparent p-4"
              >
                <ProgressiveProductImage
                  uri={imgUri}
                  thumbnailUri={selectedShade?.image || selectedProduct?.image}
                  style={{ width: '100%', height: '100%' }}
                  resizeMode="contain"
                  fallbackIconSize={36}
                />
              </View>
            ))}
          </ScrollView>

          {/* Bottom-Center Dots Pagination Indicator */}
          {productImages.length > 1 && (
            <View className="flex-row items-center justify-center gap-1.5 pb-3 bg-white">
              {productImages.map((_, idx) => (
                <TouchableOpacity
                  key={idx}
                  onPress={() => {
                    setCurrentImageIndex(idx);
                    galleryScrollRef.current?.scrollTo({ x: idx * SCREEN_WIDTH, animated: true });
                  }}
                  className={`rounded-full transition-all ${idx === currentImageIndex
                    ? 'w-6 h-1.5 bg-[#D81B60]'
                    : 'w-1.5 h-1.5 bg-slate-300'
                    }`}
                />
              ))}
            </View>
          )}
        </View>

        {/* 3. PRODUCT TITLE, VARIANT SKU & STOCK AVAILABILITY */}
        <View className="px-4 pt-3.5 pb-2.5 bg-white">
          <Text className="text-[15px] font-bold text-[#171717] leading-snug">
            {fullTitle}
          </Text>
          {(() => {
            const activeSku = selectedShade?.sku || selectedShade?.variantSku || effectiveProduct?.sku || selectedProduct?.sku || '';
            const rawStock = selectedShade?.stock ?? selectedShade?.stockQty ?? effectiveProduct?.stock ?? selectedProduct?.stock;
            const hasStockNum = rawStock !== undefined && rawStock !== null && rawStock !== '';
            const stockNum = hasStockNum ? Number(rawStock) : null;
            const inStock = stockNum === null ? (selectedShade?.inStock !== false) : stockNum > 0;
            if (!activeSku && stockNum === null) return null;
            return (
              <View className="flex-row items-center flex-wrap gap-2 mt-1.5">
                {activeSku ? (
                  <Text className="text-[10.5px] font-semibold text-[#6B7280]">
                    SKU: <Text className="text-[#171717] font-bold">{activeSku}</Text>
                  </Text>
                ) : null}
                <View className={`px-2 py-0.5 rounded-md ${inStock ? 'bg-emerald-50' : 'bg-rose-50'}`}>
                  <Text className={`text-[10px] font-bold ${inStock ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {inStock ? (stockNum !== null ? `In Stock (${stockNum})` : 'In Stock') : 'Out of Stock'}
                  </Text>
                </View>
              </View>
            );
          })()}
        </View>

        {/* 4. PRICE AND DISCOUNT LAYOUT */}
        <View className="px-4 py-3 bg-white flex-row items-center justify-between border-b border-[#F0F0F0]">
          <View>
            <View className="flex-row items-baseline gap-2 flex-wrap">
              <Text className="text-2xl font-black text-[#171717]">
                ₹{currentRolePrice}
              </Text>
              {hasDiscount && (
                <Text className="text-xs font-semibold text-[#777777] line-through">
                  ₹{displayMrp}
                </Text>
              )}
              {discountPercent > 0 && (
                <Text className="text-xs font-black text-[#16834A]">
                  {discountPercent}% Off
                </Text>
              )}
            </View>
            <Text className="text-[11px] text-[#777777] mt-0.5">
              {selectedPurchaseOption && Number(selectedPurchaseOption.quantityIncluded || 1) > 1
                ? `${selectedPurchaseOption.optionName} (${selectedPurchaseOption.quantityIncluded} ${selectedPurchaseOption.unit || 'units'} • ₹${Math.round(currentRolePrice / Number(selectedPurchaseOption.quantityIncluded || 1))}/unit) • Inclusive of all taxes`
                : 'Inclusive of all taxes'}
            </Text>
          </View>
        </View>

        {/* 5. SHADE SELECTION */}
        {shadeList.length > 0 && (
          <View className="px-4 py-4 bg-white border-b border-[#F0F0F0]">
            {/* Header: Selected Shade Name & "All Shades >" Trigger */}
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-sm font-bold text-[#171717]">
                {selectedShade?.name || selectedShade?.title || 'Selected Shade'}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  if (openShadeSheet) {
                    openShadeSheet(selectedProduct, selectedShade);
                  }
                }}
                activeOpacity={0.7}
                className="flex-row items-center gap-0.5"
              >
                <Text className="text-xs font-black text-[#D81B60]">
                  All Shades
                </Text>
                <Ionicons name="chevron-forward" size={13} color="#D81B60" />
              </TouchableOpacity>
            </View>

            {/* Horizontally Scrollable Rounded-Square Swatches */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              className="flex-row"
            >
              {shadeList.map((shade, idx) => {
                const isSelected = selectedShade && (
                  (selectedShade.id && shade.id && selectedShade.id === shade.id) ||
                  (selectedShade.name && shade.name && selectedShade.name === shade.name)
                );
                const colorHex = shade.hexColor || shade.hex_color || '#D81B60';

                return (
                  <TouchableOpacity
                    key={shade.id || shade.name || idx}
                    onPress={() => handleSelectSubProduct(shade)}
                    activeOpacity={0.8}
                    style={{
                      backgroundColor: colorHex,
                      borderColor: isSelected ? '#171717' : '#E8E8E8',
                      borderWidth: isSelected ? 2.5 : 1
                    }}
                    className="w-11 h-11 rounded-xl mr-2.5 items-center justify-center shadow-2xs"
                  >
                    {isSelected && (
                      <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* ───────────────────────────────────────────────────────────── */}
        {/* 6. QUANTITY SELECTION & ADD TO BAG */}
        {/* ───────────────────────────────────────────────────────────── */}
        <View className="px-4 py-3.5 bg-white border-b border-[#F0F0F0]">
          <View className="flex-row items-center justify-between bg-[#FFF8FA] p-3 rounded-2xl border border-[#F8D7E6]">
            <View>
              <Text className="text-xs font-extrabold text-[#1F2937]">Select Quantity</Text>
              <Text className="text-[10.5px] text-[#8C7078] mt-0.5">
                {cartQty > 0
                  ? `✨ ${cartQty} in bag • Add more units as needed`
                  : 'Add multiple units as needed'}
              </Text>
            </View>

            {/* Flexible Purchase Options Selector */}
            {visiblePurchaseOptions.length > 0 && (
              <View className="mb-3">
                <Text className="text-[11px] font-extrabold text-[#1F2937] uppercase tracking-wider mb-1.5">
                  Select Pack / Purchase Option
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
                  {visiblePurchaseOptions.map((opt) => {
                    const isActive = selectedPurchaseOption?.id === opt.id;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        onPress={() => {
                          setSelectedPurchaseOption(opt);
                          setSelectedQty(Math.max(1, opt.minPurchaseQty || 1));
                        }}
                        activeOpacity={0.8}
                        className={`mr-2 px-3 py-2 rounded-xl border ${isActive
                          ? 'bg-[#FFF0F5] border-[#D81B60]'
                          : 'bg-white border-[#E5E7EB]'
                          }`}
                      >
                        <Text className={`text-xs font-extrabold ${isActive ? 'text-[#D81B60]' : 'text-[#1F2937]'}`}>
                          {opt.optionName}
                        </Text>
                        <Text className="text-[10px] text-[#6B7280] mt-0.5">
                          {opt.quantityIncluded} {opt.unit} • ₹{opt.effectivePrice}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Stepper: [-] Qty [+] */}
            <View className="flex-row items-center bg-white rounded-xl border border-[#F0E3EA] p-1 shadow-2xs">
              <TouchableOpacity
                onPress={() => {
                  const minQ = Math.max(1, selectedPurchaseOption?.minPurchaseQty || 1);
                  const step = Math.max(1, selectedPurchaseOption?.qtyMultiple || 1);
                  setSelectedQty(prev => Math.max(minQ, prev - step));
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
                className="w-7 h-7 rounded-lg bg-[#FFF0F5] items-center justify-center"
              >
                <Ionicons name="remove" size={15} color="#D81B60" />
              </TouchableOpacity>

              <Text className="text-sm font-black text-[#1F2937] px-3.5 min-w-[34px] text-center">
                {selectedQty}
              </Text>

              <TouchableOpacity
                onPress={() => {
                  const step = Math.max(1, selectedPurchaseOption?.qtyMultiple || 1);
                  setSelectedQty(prev => prev + step);
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
                className="w-7 h-7 rounded-lg bg-[#FFF0F5] items-center justify-center"
              >
                <Ionicons name="add" size={15} color="#D81B60" />
              </TouchableOpacity>
            </View>
          </View>

          {/* In-Page Add to Bag CTA */}
          <TouchableOpacity
            onPress={handleAddToCart}
            activeOpacity={0.85}
            style={styles.addToCartButton}
            className="w-full h-12 rounded-2xl flex-row items-center justify-center gap-2 shadow-md active:bg-[#C2185B] mt-3"
          >
            <Ionicons name="bag-handle" size={18} color="#FFFFFF" />
            <Text className="text-white text-xs font-black uppercase tracking-wider">
              {cartQty > 0
                ? `Add ${selectedQty} More to Bag • ₹${currentRolePrice * selectedQty}`
                : `Add to Bag • ₹${currentRolePrice * selectedQty}`}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Dynamic Manual Description */}
        {(() => {
          const desc = String(effectiveProduct?.description || selectedProduct?.description || '').trim();
          if (!desc) return null;
          return (
            <View className="px-4 py-3 bg-white border-b border-[#F0F0F0]">
              <Text className="text-[10px] font-black uppercase text-gray-400 tracking-wider mb-1">
                Description
              </Text>
              <Text className="text-xs text-gray-700 leading-relaxed font-normal">
                {desc}
              </Text>
            </View>
          );
        })()}

        {/* Dynamic Master Attributes / Product Specifications */}
        {(() => {
          const mergedAttrs = {
            ...(effectiveProduct?.attributes && typeof effectiveProduct.attributes === 'object' ? effectiveProduct.attributes : {}),
            ...(selectedProduct?.attributes && typeof selectedProduct.attributes === 'object' ? selectedProduct.attributes : {}),
            ...(selectedShade?.attributes && typeof selectedShade.attributes === 'object' ? selectedShade.attributes : {}),
          };

          const isExcludedSpecKey = (rawKey) => {
            const norm = String(rawKey || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            if (!norm) return true;
            // Remove all GST-related fields (GST Percentage, GST Amount, GST, CGST, SGST, IGST) and Final MRP
            if (norm.includes('gst') || norm === 'finalmrp') return true;
            return false;
          };

          const isHexColorValue = (val) => /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/.test(String(val || '').trim());
          const isColorKey = (rawKey) => {
            const norm = String(rawKey || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            return norm.includes('hex') || norm === 'colorcode' || norm === 'colourcode' || norm === 'rgb';
          };
          const isShadeCodeKey = (rawKey) => {
            const norm = String(rawKey || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            return norm === 'shadecode' || norm === 'variantcode';
          };

          const validEntries = Object.entries(mergedAttrs).filter(([k, v]) => {
            if (isExcludedSpecKey(k)) return false;
            if (v === undefined || v === null || String(v).trim().length === 0) return false;
            // When product has multiple shades, omit redundant single shade-code chip in favor of the full shade color previews below
            if (shadeList.length > 1 && isShadeCodeKey(k)) return false;
            return true;
          });

          const activeShadeColor = selectedShade?.hexColor || selectedShade?.hex_color || mergedAttrs.hexColor || mergedAttrs.hex_color;
          const hasMultipleShades = shadeList.length > 1;

          if (validEntries.length === 0 && !hasMultipleShades) return null;

          return (
            <View className="px-4 py-3 bg-white border-b border-[#F0F0F0]">
              <Text className="text-[10px] font-black uppercase text-gray-400 tracking-wider mb-2">
                Product Specifications
              </Text>
              {validEntries.length > 0 && (
                <View className="flex-row flex-wrap gap-1.5">
                  {validEntries.map(([k, v]) => {
                    const strVal = String(v).trim();
                    const showHexSwatch = isHexColorValue(strVal) || isColorKey(k);
                    const showShadeColorSwatch = isShadeCodeKey(k);

                    if (showHexSwatch || showShadeColorSwatch) {
                      const resolvedColor = isHexColorValue(strVal)
                        ? strVal
                        : (isHexColorValue(activeShadeColor) ? String(activeShadeColor).trim() : null);

                      if (!resolvedColor) {
                        // Do not display raw shade/hex code if no valid color is available
                        return showShadeColorSwatch && selectedShade?.name ? (
                          <View key={k} className="px-2.5 py-1 rounded-lg bg-pink-50/70 border border-pink-100 flex-row items-center gap-1.5">
                            <Text className="text-[10px] font-bold text-gray-500 uppercase">Shade:</Text>
                            <Text className="text-[10.5px] font-black text-[#D81B60]">{selectedShade.name}</Text>
                          </View>
                        ) : null;
                      }

                      return (
                        <View key={k} className="px-2.5 py-1 rounded-lg bg-pink-50/70 border border-pink-100 flex-row items-center gap-1.5">
                          <Text className="text-[10px] font-bold text-gray-500 uppercase">
                            Shade:
                          </Text>
                          <View
                            style={{
                              width: 14,
                              height: 14,
                              borderRadius: 7,
                              backgroundColor: resolvedColor,
                              borderWidth: 1,
                              borderColor: '#D1D5DB',
                            }}
                          />
                          {showShadeColorSwatch && selectedShade?.name ? (
                            <Text className="text-[10.5px] font-black text-[#D81B60]">{selectedShade.name}</Text>
                          ) : null}
                        </View>
                      );
                    }

                    return (
                      <View key={k} className="px-2.5 py-1 rounded-lg bg-pink-50/70 border border-pink-100 flex-row items-center gap-1">
                        <Text className="text-[10px] font-bold text-gray-500 uppercase">{k}:</Text>
                        <Text className="text-[10.5px] font-black text-[#D81B60]">{strVal}</Text>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Multiple Shades: Display each shade with its actual color preview instead of shade code */}
              {hasMultipleShades && (
                <View className={validEntries.length > 0 ? 'mt-2.5 pt-2.5 border-t border-pink-100/70' : ''}>
                  <Text className="text-[10px] font-bold text-gray-500 uppercase mb-1.5">
                    Available Shades ({shadeList.length})
                  </Text>
                  <View className="flex-row flex-wrap gap-1.5">
                    {shadeList.map((shade, sIdx) => {
                      const swatchColor = shade.hexColor || shade.hex_color || '#D81B60';
                      const shadeLabel = resolveShadeDisplayName(shade, sIdx + 1);
                      const isCurrentShade = selectedShade && (
                        (selectedShade.id && shade.id && selectedShade.id === shade.id) ||
                        (selectedShade.name && shade.name && selectedShade.name === shade.name)
                      );
                      return (
                        <TouchableOpacity
                          key={shade.id || shade.name || sIdx}
                          onPress={() => handleSelectSubProduct(shade)}
                          activeOpacity={0.8}
                          className={`px-2.5 py-1 rounded-lg border flex-row items-center gap-1.5 ${isCurrentShade
                            ? 'bg-[#FFF0F5] border-[#D81B60]'
                            : 'bg-pink-50/40 border-pink-100'
                            }`}
                        >
                          <View
                            style={{
                              width: 14,
                              height: 14,
                              borderRadius: 7,
                              backgroundColor: swatchColor,
                              borderWidth: 1,
                              borderColor: isCurrentShade ? '#D81B60' : '#D1D5DB',
                            }}
                          />
                          <Text
                            className={`text-[10.5px] font-bold ${isCurrentShade ? 'text-[#D81B60]' : 'text-gray-700'
                              }`}
                            numberOfLines={1}
                          >
                            {shadeLabel}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>
          );
        })()}

        {/* 7. MORE PRODUCTS FROM THE SAME BRAND */}
        {brandProducts.length > 0 && (
          <View className="px-4 py-4 bg-white border-b border-[#F0F0F0]">
            <Text className="text-sm font-bold text-[#171717] mb-3">
              More Products from {brandName}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              className="flex-row"
            >
              {brandProducts.map((item, idx) => {
                const isCurrent = item.id === selectedProduct.id || idx === 0;
                const promoBadge = item.category || (idx % 2 === 0 ? 'Hydrating' : 'Bestseller');
                return (
                  <TouchableOpacity
                    key={item.id || idx}
                    onPress={() => {
                      setSelectedProduct(item);
                    }}
                    activeOpacity={0.85}
                    style={{
                      borderColor: isCurrent ? '#D81B60' : '#E8E8E8',
                      borderWidth: isCurrent ? 2 : 1
                    }}
                    className="w-32 mr-3 bg-white rounded-2xl p-2.5 items-center justify-between shadow-2xs"
                  >
                    <View className="bg-white px-2 py-0.5 rounded-full mb-1">
                      <Text className="text-[9px] font-bold text-[#D81B60]">
                        {promoBadge}
                      </Text>
                    </View>

                    <View className="w-20 h-20 items-center justify-center my-1">
                      <Image
                        source={getSafeImageSource(item.image, '')}
                        className="w-full h-full"
                        resizeMode="contain"
                      />
                    </View>

                    <Text
                      className="text-xs font-bold text-[#171717] text-center"
                      numberOfLines={2}
                    >
                      {item.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* 8. Quantity Discount Tiers */}
        {(() => {
          const effectiveRole = (isB2BRole(userRole) && !isB2BVerified) ? 'general' : userRole;
          const roleTiers = getProductTiersForRole(selectedProduct, effectiveRole, selectedShade);
          if (!roleTiers || roleTiers.length === 0) return null;

          return (
            <View className="mx-4 my-3 p-3 bg-slate-50 rounded-2xl border border-slate-200">
              <Text className="text-[10px] font-black uppercase text-[#D81B60] mb-2">
                Quantity Tier Pricing ({effectiveRole.toUpperCase()})
              </Text>
              <View className="flex-row flex-wrap gap-1.5">
                {roleTiers.map((tier, tIdx) => {
                  const tierUnitPrice = getRolePrice(selectedProduct, effectiveRole, selectedShade, Number(tier.minQty));
                  const isActive = cartQty >= Number(tier.minQty);
                  return (
                    <View
                      key={tier.id || tIdx}
                      className={`p-2 rounded-xl border items-center min-w-[70px] ${isActive ? 'bg-white border-[#D81B60]' : 'bg-white border-slate-200'
                        }`}
                    >
                      <Text className="text-[10px] font-bold text-gray-800">{tier.minQty}+ units</Text>
                      <Text className="text-xs font-black text-gray-900 mt-0.5">₹{tierUnitPrice}</Text>
                      {Number(tier.additionalDiscount) > 0 && (
                        <Text className="text-[9px] font-bold text-emerald-600">+{tier.additionalDiscount}% OFF</Text>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })()}
      </ScrollView>

      {/* ───────────────────────────────────────────────────────────────── */}
      {/* 8. NYKAA-STYLE FIXED STICKY FOOTER CTA */}
      {/* ───────────────────────────────────────────────────────────────── */}
      <View
        style={styles.stickyFooter}
        className="bg-white border-t border-[#F0E6EC] px-4 py-2.5 flex-row items-center gap-3"
      >
        {/* Wishlist Button */}
        <TouchableOpacity
          onPress={() => toggleFavorite(selectedProduct)}
          activeOpacity={0.75}
          className="w-12 h-12 rounded-2xl bg-white border border-[#E8E8E8] items-center justify-center shadow-2xs"
        >
          <Ionicons
            name={isLiked ? "heart" : "heart-outline"}
            size={22}
            color={isLiked ? "#D81B60" : "#171717"}
          />
        </TouchableOpacity>

        {/* Add to Bag CTA Button */}
        <TouchableOpacity
          onPress={handleAddToCart}
          activeOpacity={0.85}
          style={styles.addToCartButton}
          className="flex-1 h-12 rounded-2xl flex-row items-center justify-center gap-2 shadow-md active:bg-[#C2185B]"
        >
          <Ionicons name="bag-handle" size={18} color="#FFFFFF" />
          <Text className="text-white text-xs font-black uppercase tracking-wider">
            {cartQty > 0
              ? `Add More • ₹${currentRolePrice * selectedQty}`
              : `Add to Bag • ₹${currentRolePrice * selectedQty}`}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Celebratory In-App Toast */}
      {addedToastMessage && (
        <View style={styles.toastContainer}>
          <Ionicons name="checkmark-circle" size={16} color="#4ADE80" />
          <Text className="text-white text-xs font-bold">{addedToastMessage}</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  scrollContainer: {
    paddingBottom: 24
  },
  stickyFooter: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F3E8EE',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 8,
    paddingBottom: Platform.OS === 'ios' ? 24 : 10,
  },
  addToCartButton: {
    backgroundColor: '#D81B60',
    shadowColor: '#D81B60',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4
  },
  toastContainer: {
    position: 'absolute',
    bottom: 74,
    alignSelf: 'center',
    backgroundColor: 'rgba(23, 23, 23, 0.95)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    zIndex: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 20
  }
});

export default ProductDetailScreen;
