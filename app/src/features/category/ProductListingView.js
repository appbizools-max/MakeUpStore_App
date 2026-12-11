import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  Modal,
  useWindowDimensions,
  Platform
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { getSafeImageSource } from '../../utils/imageUtils';
import { PurplleProductCard } from '../../components/PurplleProductCard';
import { PremiumFilterBottomSheet } from '../../components/PremiumFilterBottomSheet';
import { CategoryHeader } from './components/CategoryHeader';
import { getCartQuantityMap } from '../../utils/cartKeyUtils';
import { filterProductsByHierarchy } from '../../config/categoriesHierarchy';

export const ProductListingView = ({
  category,
  subcategory,
  leafCategory,
  onBack,
  products = []
}) => {
  const { width: screenWidth } = useWindowDimensions();
  const numColumns = screenWidth >= 768 ? 3 : 2;
  const cardWidth = Math.max(136, Math.floor((screenWidth - 28 - (numColumns - 1) * 10) / numColumns));
  const appCtx = useApp() || {};
  const {
    userRole,
    getRolePrice,
    setSelectedProduct,
    setSelectedShade,
    rememberSelectedShade,
    setCurrentScreen,
    cart = [],
    addToCart,
    updateCartQuantity,
    removeFromCart,
    isFavorite,
    toggleFavorite,
    categories = [],
    subcategories = []
  } = appCtx;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSort, setSelectedSort] = useState('featured'); // 'featured', 'price_asc', 'price_desc', 'rating'
  const [selectedBrand, setSelectedBrand] = useState('ALL');
  const [selectedPriceTier, setSelectedPriceTier] = useState('ALL'); // 'ALL', 'u500', '500_1000', 'a1000'
  const [showSortModal, setShowSortModal] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [selectedBrands, setSelectedBrands] = useState([]);
  const [selectedPriceRange, setSelectedPriceRange] = useState('all');
  const [selectedDiscount, setSelectedDiscount] = useState(0);
  const [visibleCount, setVisibleCount] = useState(24);

  useEffect(() => {
    setVisibleCount(24);
  }, [category, subcategory, leafCategory, searchQuery, selectedBrand, selectedBrands, selectedPriceRange, selectedDiscount, selectedSort]);

  // Cart quantity map (Purplle-style keyed by cartKey)
  const cartQuantityMap = useMemo(() => {
    return getCartQuantityMap(cart);
  }, [cart]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedBrands.length > 0) count += selectedBrands.length;
    if (selectedPriceRange !== 'all') count++;
    if (selectedDiscount > 0) count++;
    return count;
  }, [selectedBrands, selectedPriceRange, selectedDiscount]);

  // Resolve strictly filtered products matching category and subcategory
  const effectiveProducts = useMemo(() => {
    if (products && products.length > 0) return products;
    if (category || subcategory || leafCategory) {
      return filterProductsByHierarchy(
        appCtx.activeProducts || [],
        category?.name || (typeof category === 'string' ? category : null),
        subcategory?.name || (typeof subcategory === 'string' ? subcategory : null),
        leafCategory
      );
    }
    return products || [];
  }, [products, category, subcategory, leafCategory, appCtx.activeProducts]);

  // Unique brands list from current products
  const availableBrands = useMemo(() => {
    const brandSet = new Set();
    effectiveProducts.forEach(p => {
      const b = p.brandName || p.brand_name || p.brand;
      if (b && typeof b === 'string') brandSet.add(b.trim());
    });
    return Array.from(brandSet);
  }, [effectiveProducts]);

  // Filter and sort products
  const filteredProducts = useMemo(() => {
    let list = [...effectiveProducts];

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(p => {
        const name = (p.name || '').toLowerCase();
        const brand = (p.brandName || p.brand_name || p.brand || '').toLowerCase();
        const cat = (p.category || '').toLowerCase();
        return name.includes(q) || brand.includes(q) || cat.includes(q);
      });
    }

    // Brand filter (Legacy single brand)
    if (selectedBrand !== 'ALL') {
      list = list.filter(p => {
        const b = p.brandName || p.brand_name || p.brand || '';
        return b.toLowerCase() === selectedBrand.toLowerCase();
      });
    }

    // Multi-select brands filter
    if (selectedBrands.length > 0) {
      const lowerBrands = selectedBrands.map(b => b.toLowerCase().trim());
      list = list.filter(p => {
        const b = (p.brandName || p.brand_name || p.brand || '').toLowerCase().trim();
        return lowerBrands.includes(b);
      });
    }

    // Price tier filter
    if (selectedPriceTier !== 'ALL') {
      list = list.filter(p => {
        const price = getRolePrice(p, userRole);
        if (selectedPriceTier === 'u500') return price < 500;
        if (selectedPriceTier === '500_1000') return price >= 500 && price <= 1000;
        if (selectedPriceTier === 'a1000') return price > 1000;
        return true;
      });
    }

    // Price range filter
    if (selectedPriceRange !== 'all') {
      list = list.filter(p => {
        const price = getRolePrice(p, userRole);
        if (selectedPriceRange === 'u500') return price < 500;
        if (selectedPriceRange === '500_1000') return price >= 500 && price <= 1000;
        if (selectedPriceRange === '1000_2000') return price >= 1000 && price <= 2000;
        if (selectedPriceRange === 'a2000') return price > 2000;
        return true;
      });
    }

    // Discount filter
    if (selectedDiscount > 0) {
      list = list.filter(p => {
        const rolePrice = getRolePrice(p, userRole);
        const mrp = Number(p.mrp) || rolePrice;
        const disc = mrp > rolePrice ? Math.round(((mrp - rolePrice) / mrp) * 100) : 0;
        return disc >= selectedDiscount;
      });
    }

    // Sort order
    if (selectedSort === 'price_asc') {
      list.sort((a, b) => getRolePrice(a, userRole) - getRolePrice(b, userRole));
    } else if (selectedSort === 'price_desc') {
      list.sort((a, b) => getRolePrice(b, userRole) - getRolePrice(a, userRole));
    } else if (selectedSort === 'newest') {
      list.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    } else {
      // Default: priority sequence arrangement from admin
      list.sort((a, b) => {
        const orderA = Number(a.sort_order ?? a.display_order ?? a.priority) || 99999;
        const orderB = Number(b.sort_order ?? b.display_order ?? b.priority) || 99999;
        return orderA - orderB;
      });
    }

    return list;
  }, [products, searchQuery, selectedBrand, selectedBrands, selectedPriceTier, selectedPriceRange, selectedDiscount, selectedSort, userRole, getRolePrice]);

  const handleProductPress = (product) => {
    if (setSelectedProduct) setSelectedProduct(product);
    if (setCurrentScreen) setCurrentScreen('product');
  };

  const handleAddToCart = (e, product) => {
    e.stopPropagation();
    addToCart(product, 1);
  };

  const handleIncrement = (e, product, currentQty) => {
    e.stopPropagation();
    updateCartQuantity(product.id, currentQty + 1);
  };

  const handleDecrement = (e, product, currentQty) => {
    e.stopPropagation();
    if (currentQty > 1) {
      updateCartQuantity(product.id, currentQty - 1);
    } else {
      removeFromCart(product.id);
    }
  };

  const hasActiveFilters = searchQuery.trim() !== '' || selectedBrand !== 'ALL' || selectedPriceTier !== 'ALL' || selectedSort !== 'featured';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedBrand('ALL');
    setSelectedPriceTier('ALL');
    setSelectedSort('featured');
  };

  return (
    <View className="flex-1 bg-white">
      {/* ── TOP FIXED STANDARDIZED HEADER ───────────────────────────── */}
      <CategoryHeader
        parentTitle="Back"
        onBack={onBack}
        onSort={() => setShowSortModal(true)}
        onFilter={() => setShowFilterModal(true)}
        activeFilterCount={activeFilterCount}
      />

      {/* Dynamic Search Bar (Height 52px, Rounded, Light Pink #FFF0F5) */}
      <View
        style={{
          borderBottomWidth: 1,
          borderBottomColor: '#F0E3EA',
          backgroundColor: '#FFFFFF',
          paddingHorizontal: 16,
          paddingVertical: 8,
        }}
      >
        <View
          style={{
            height: 48,
            backgroundColor: '#FFFFFF',
            borderColor: '#F0E3EA',
            borderWidth: 1,
            borderRadius: 16,
          }}
          className="flex-row items-center px-3.5"
        >
          <Ionicons name="search" size={18} color="#D81B60" />
          <TextInput
            placeholder={`Search in ${leafCategory?.name || subcategory?.name || category?.name || 'Products'}...`}
            placeholderTextColor="#B0909A"
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={{ color: '#33252F' }}
            className="flex-1 ml-2 text-xs font-medium p-0"
          />
          {searchQuery.trim().length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close-circle" size={18} color="#82727C" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ── HORIZONTALLY SCROLLABLE FILTER BAR ───────────────────────── */}
      <View
        style={{
          borderBottomWidth: 1,
          borderBottomColor: '#F0E3EA',
          backgroundColor: '#FFFFFF',
        }}
        className="py-2.5"
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16 }}
        >
          {/* Price Filters */}
          {[
            { id: 'ALL', label: 'All Prices' },
            { id: 'u500', label: 'Under ₹500' },
            { id: '500_1000', label: '₹500 - ₹1,000' },
            { id: 'a1000', label: 'Above ₹1,000' },
          ].map((tier) => {
            const isSelected = selectedPriceTier === tier.id;
            return (
              <TouchableOpacity
                key={tier.id}
                onPress={() => setSelectedPriceTier(tier.id)}
                activeOpacity={0.8}
                style={{
                  backgroundColor: isSelected ? '#D81B60' : '#FFFFFF',
                  borderColor: isSelected ? '#D81B60' : '#F0E3EA',
                  borderWidth: 1,
                }}
                className="px-3.5 py-1.5 rounded-full mr-2 shadow-2xs"
              >
                <Text
                  style={{ color: isSelected ? '#FFFFFF' : '#33252F' }}
                  className="text-xs font-semibold"
                >
                  {tier.label}
                </Text>
              </TouchableOpacity>
            );
          })}

          {/* Brands */}
          {availableBrands.map((b) => {
            const isSelected = selectedBrand === b;
            return (
              <TouchableOpacity
                key={b}
                onPress={() => setSelectedBrand(selectedBrand === b ? 'ALL' : b)}
                activeOpacity={0.8}
                style={{
                  backgroundColor: isSelected ? '#33252F' : '#FFFFFF',
                  borderColor: isSelected ? '#33252F' : '#F0E3EA',
                  borderWidth: 1,
                }}
                className="px-3.5 py-1.5 rounded-full mr-2 shadow-2xs"
              >
                <Text
                  style={{ color: isSelected ? '#FFFFFF' : '#33252F' }}
                  className="text-xs font-semibold"
                >
                  {b}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* ── RESPONSIVE MULTI-COLUMN PRODUCT GRID ─────────────────────── */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={120}
        onScroll={(e) => {
          if (filteredProducts.length <= visibleCount) return;
          const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
          if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 350) {
            setVisibleCount(prev => (prev < filteredProducts.length ? prev + 24 : prev));
          }
        }}
        contentContainerStyle={{
          paddingHorizontal: 14,
          paddingTop: 12,
          paddingBottom: 110, // Safe-area bottom padding to prevent bottom navigation overlap
        }}
      >
        {filteredProducts.length === 0 ? (
          <View className="items-center justify-center py-16 px-6">
            <View
              style={{
                backgroundColor: '#FFFFFF',
                borderColor: '#F0E3EA',
                borderWidth: 1,
              }}
              className="w-16 h-16 rounded-full items-center justify-center mb-3 shadow-2xs"
            >
              <Ionicons name="sparkles-outline" size={28} color="#D81B60" />
            </View>
            <Text style={{ color: '#33252F' }} className="text-base font-extrabold mb-1 text-center">
              No Products Found
            </Text>
            <Text style={{ color: '#82727C' }} className="text-xs text-center mb-4 leading-4">
              We couldn't find matches for this selection with active filters.
            </Text>
            {hasActiveFilters && (
              <TouchableOpacity
                onPress={resetFilters}
                style={{ backgroundColor: '#D81B60' }}
                className="px-4 py-2 rounded-xl shadow-xs"
              >
                <Text className="text-xs font-bold text-white">Reset Filters</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View className="flex-row flex-wrap justify-between gap-y-3">
            {filteredProducts.slice(0, visibleCount).map((product) => (
              <PurplleProductCard
                key={product.id}
                product={product}
                cardWidth={cardWidth}
                userRole={userRole}
                getRolePrice={getRolePrice}
                cart={cart}
                cartQuantityMap={cartQuantityMap}
                addToCart={addToCart}
                updateCartQuantity={updateCartQuantity}
                removeFromCart={removeFromCart}
                isFavorite={isFavorite}
                toggleFavorite={toggleFavorite}
                rememberSelectedShade={rememberSelectedShade}
                setSelectedShade={setSelectedShade}
                onPressProduct={(prod, shade) => {
                  if (setSelectedShade && shade) setSelectedShade(shade);
                  if (rememberSelectedShade && (prod?.id || prod?.parentProductId)) {
                    appCtx.rememberSelectedShade(prod.parentProductId || prod.id, shade);
                  }
                  handleProductPress(prod);
                }}
              />
            ))}
          </View>
        )}

        {filteredProducts.length > visibleCount && (
          <View className="mt-5 mb-2 items-center">
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setVisibleCount(prev => prev + 24)}
              style={{
                backgroundColor: '#FFFFFF',
                borderColor: '#D81B60',
                borderWidth: 1.5,
                borderRadius: 9999,
                paddingVertical: 10,
                paddingHorizontal: 24,
                shadowColor: '#D81B60',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.08,
                shadowRadius: 4,
                elevation: 2,
              }}
            >
              <Text style={{ color: '#D81B60', fontWeight: '800', fontSize: 12 }}>
                Load More Products ({Math.min(visibleCount, filteredProducts.length)} of {filteredProducts.length})
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* ── PREMIUM FILTER BOTTOM SHEET ───────────────────────────── */}
      <PremiumFilterBottomSheet
        visible={showFilterModal}
        onClose={() => setShowFilterModal(false)}
        categories={categories}
        subcategories={subcategories}
        brands={availableBrands.map(b => ({ name: b }))}
        selectedCategory={category?.name || 'All'}
        selectedSubcategory={subcategory?.name || 'All'}
        selectedBrands={selectedBrands}
        onToggleBrand={(bName) => {
          setSelectedBrands(prev =>
            prev.includes(bName) ? prev.filter(x => x !== bName) : [...prev, bName]
          );
        }}
        onClearBrands={() => setSelectedBrands([])}
        selectedPriceRange={selectedPriceRange}
        onSelectPriceRange={setSelectedPriceRange}
        selectedDiscount={selectedDiscount}
        onSelectDiscount={setSelectedDiscount}
        activeFilterCount={activeFilterCount}
        onClearAll={() => {
          setSelectedBrands([]);
          setSelectedPriceRange('all');
          setSelectedDiscount(0);
          setSelectedBrand('ALL');
          setSelectedPriceTier('ALL');
        }}
        onApply={() => setShowFilterModal(false)}
        totalMatchingCount={filteredProducts.length}
      />

      {/* ── SORT MODAL ──────────────────────────────────────────────── */}
      <Modal visible={showSortModal} transparent animationType="fade">
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setShowSortModal(false)}
          className="flex-1 bg-black/40 justify-end"
        >
          <View className="bg-white rounded-t-3xl p-5 pb-8">
            <View className="flex-row justify-between items-center mb-4 pb-2 border-b border-gray-100">
              <Text className="text-base font-black text-[#3A2430]">Sort Products By</Text>
              <TouchableOpacity onPress={() => setShowSortModal(false)}>
                <Ionicons name="close" size={20} color="#8C7078" />
              </TouchableOpacity>
            </View>

            {[
              { id: 'featured', label: 'Recommended Priority' },
              { id: 'price_asc', label: 'Price: Low to High' },
              { id: 'price_desc', label: 'Price: High to Low' },
              { id: 'newest', label: 'Newest Arrivals' }
            ].map(item => (
              <TouchableOpacity
                key={item.id}
                onPress={() => {
                  setSelectedSort(item.id);
                  setShowSortModal(false);
                }}
                className="flex-row items-center justify-between py-3 border-b border-gray-50"
              >
                <Text
                  className={`text-sm ${
                    selectedSort === item.id ? 'font-black text-[#D81B60]' : 'font-semibold text-[#3A2430]'
                  }`}
                >
                  {item.label}
                </Text>
                {selectedSort === item.id && (
                  <Ionicons name="checkmark-circle" size={18} color="#D81B60" />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

export const ProductListingPage = ProductListingView;
export default ProductListingView;
