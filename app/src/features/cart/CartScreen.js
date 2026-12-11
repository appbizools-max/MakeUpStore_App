import { cleanProductDisplayName } from '../../utils/productDisplayNameUtils';
import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, TextInput, Alert, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { getSafeImageSource } from '../../utils/imageUtils';
import { getAddOnRecommendations, getSafeProductShades } from '../../utils/recommendationEngine';

export const CartScreen = () => {
  const {
    cart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    userRole,
    getRolePrice,
    getCartItemUnitPrice,
    setCurrentScreen,
    activeProducts,
    recommendationConfig,
    setSelectedProduct,
    getDeliveryFee,
    storeSettings,
    goBack
  } = useApp();


  const [quickShadeModalItem, setQuickShadeModalItem] = useState(null);
  const [selectedQuickShade, setSelectedQuickShade] = useState(null);
  const [addedToastMessage, setAddedToastMessage] = useState(null);
  const [locallyAddedIds, setLocallyAddedIds] = useState([]);

  useEffect(() => {
    if (addedToastMessage) {
      const timer = setTimeout(() => setAddedToastMessage(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [addedToastMessage]);

  const cartAddOns = useMemo(() => {
    if (recommendationConfig?.enabled === false || !cart || cart.length === 0) return [];
    const recs = getAddOnRecommendations(cart, activeProducts, cart, {
      maxCount: (recommendationConfig?.maxAddOns || 8) + locallyAddedIds.length,
      frequentlyBoughtTogether: recommendationConfig?.frequentlyBoughtTogether !== false,
      popularProductsFallback: recommendationConfig?.popularProductsFallback !== false
    });
    return recs.filter(p => !locallyAddedIds.includes(p.id)).slice(0, recommendationConfig?.maxAddOns || 8);
  }, [cart, activeProducts, recommendationConfig, locallyAddedIds]);

  const handleAddOnPress = (product) => {
    const subItems = getSafeProductShades(product);
    if (subItems.length > 1) {
      setQuickShadeModalItem(product);
      setSelectedQuickShade(subItems[0]);
    } else {
      const chosenShade = subItems.length === 1 ? subItems[0] : null;
      addToCart(product, 1, chosenShade);
      setLocallyAddedIds(prev => [...prev, product.id]);
      setAddedToastMessage(`Added ${product.name} to cart! ✨`);
    }
  };

  const handleConfirmQuickShadeAdd = () => {
    if (!quickShadeModalItem) return;
    addToCart(quickShadeModalItem, 1, selectedQuickShade);
    setLocallyAddedIds(prev => [...prev, quickShadeModalItem.id]);
    setAddedToastMessage(`Added ${quickShadeModalItem.name}${selectedQuickShade ? ` (${selectedQuickShade.name})` : ''} to cart! ✨`);
    setQuickShadeModalItem(null);
    setSelectedQuickShade(null);
  };

  const { totalItemCount, mrpTotal, bagTotal } = useMemo(() => {
    let count = 0;
    let mrp = 0;
    let bag = 0;

    for (const item of cart) {
      count += item.quantity;
      const rolePrice = typeof getCartItemUnitPrice === 'function'
        ? getCartItemUnitPrice(item)
        : getRolePrice(item.product, userRole, item.shade, item.quantity);
      const packMultiplier = Math.max(1, Number(item.purchaseOption?.quantityIncluded || 1));
      const baseMrp = Number(item.shade?.mrp || item.shade?.priceOverride || item.product.mrp || 0) * packMultiplier;
      const originalMrp = baseMrp > rolePrice ? baseMrp : rolePrice;
      mrp += (originalMrp * item.quantity);
      bag += (rolePrice * item.quantity);
    }

    return { totalItemCount: count, mrpTotal: mrp, bagTotal: bag };
  }, [cart, userRole, getRolePrice, getCartItemUnitPrice]);

  const productSavings = Math.max(0, mrpTotal - bagTotal);
  const totalSavings = productSavings;
  const rawDelivery = getDeliveryFee ? getDeliveryFee(bagTotal) : 0;
  const deliveryCalc = typeof rawDelivery === 'object' && rawDelivery !== null ? rawDelivery : { fee: Number(rawDelivery || 0), isFree: Number(rawDelivery || 0) === 0 };
  const deliveryFee = Number(deliveryCalc?.fee ?? 0);
  const isFreeDelivery = deliveryCalc?.isFree ?? (deliveryFee === 0);
  const freeThreshold = Number(storeSettings?.delivery?.freeDeliveryThreshold ?? 500);
  const minOrder = Number(storeSettings?.delivery?.minOrderAmount ?? 0);
  const isBelowMinOrder = minOrder > 0 && bagTotal < minOrder;
  const isStoreClosed = storeSettings?.operations?.isAcceptingOrders === false;
  const totalPayable = (bagTotal + deliveryFee);

  const handleProceedToCheckout = () => {
    if (isStoreClosed) {
      alert(storeSettings?.operations?.pauseOrdersNotice || 'We are temporarily not taking new orders. Please check back shortly.');
      return;
    }
    if (isBelowMinOrder) {
      alert(`Minimum order amount is ₹${minOrder}. Please add ₹${minOrder - bagTotal} more to proceed.`);
      return;
    }
    setCurrentScreen('checkout');
  };

  if (cart.length === 0) {
    return (
      <View className="flex-1 bg-white p-6 justify-center items-center">
        <View className="w-16 h-16 rounded-full bg-white items-center justify-center border border-[#FCE4EC] mb-4">
          <Ionicons name="bag-handle-outline" size={32} color="#D81B60" />
        </View>
        <Text className="text-lg font-extrabold text-[#3A2430] mb-1">Your Cart is Empty</Text>
        <Text className="text-xs text-[#8C7078] text-center mb-6">Explore our luxury beauty collections and add items to your cart.</Text>
        <TouchableOpacity
          onPress={() => setCurrentScreen('home')}
          className="bg-[#D81B60] px-6 py-3.5 rounded-full shadow-md"
        >
          <Text className="text-xs font-bold text-white uppercase tracking-wider">Explore Products</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleClearAll = () => {
    Alert.alert(
      'Clear Entire Cart',
      `Are you sure you want to remove all ${totalItemCount} item${totalItemCount > 1 ? 's' : ''} from your cart?`,
      [
        { text: 'Keep Items', style: 'cancel' },
        {
          text: 'Yes, Clear All',
          style: 'destructive',
          onPress: () => clearCart()
        }
      ]
    );
  };

  return (
    <View className="flex-1 bg-white">
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets={true} contentContainerStyle={{ padding: 16, paddingBottom: 110 }} className="bg-white">
        {/* Header Title with Back Button & Clear All Button */}
        <View className="flex-row items-center justify-between mb-4 mt-1">
          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              onPress={() => {
                if (typeof goBack === 'function') goBack();
                else setCurrentScreen('home');
              }}
              activeOpacity={0.7}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              className="w-9 h-9 rounded-full bg-white border border-[#F0E3EA] items-center justify-center shadow-2xs mr-1"
            >
              <Ionicons name="chevron-back" size={20} color="#D81B60" />
            </TouchableOpacity>
            <Text className="text-2xl font-black text-[#3A2430]">
              My Cart ({totalItemCount})
            </Text>
          </View>
          <TouchableOpacity
            onPress={handleClearAll}
            className="flex-row items-center gap-1.5 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-full"
            activeOpacity={0.8}
          >
            <Ionicons name="trash-outline" size={14} color="#E11D48" />
            <Text className="text-xs font-bold text-rose-600">Clear All</Text>
          </TouchableOpacity>
        </View>

        {/* Cart Item Cards */}
        {cart.map((item) => {
          const { product, quantity, shade } = item;
          const cartItemId = item.id || (shade ? `${product.id}_${shade.id || shade.name}` : product.id);
          const rolePrice = typeof getCartItemUnitPrice === 'function'
            ? getCartItemUnitPrice(item)
            : getRolePrice(product, userRole, shade, quantity);
          const packMultiplier = Math.max(1, Number(item.purchaseOption?.quantityIncluded || 1));
          const shadeMrp = Number(shade?.mrp || shade?.priceOverride || product.mrp || 0) * packMultiplier;
          const originalMrp = shadeMrp > rolePrice ? shadeMrp : rolePrice;
          const isRealShade = shade && shade.name && !['default', 'default shade', 'standard', 'standard formulation', 'n/a', 'non-shade', 'n/a (non-shade)', 'default variant'].includes(String(shade.name).trim().toLowerCase());
          const shadeText = isRealShade ? `Shade: ${shade.name}` : (product.category ? `Category: ${product.category}` : '');

          return (
            <View
              key={cartItemId}
              className="bg-white rounded-3xl border border-[#FCE4EC] p-3 mb-3.5 flex-row items-center gap-3 shadow-2xs"
            >
              {/* Product Image Stage */}
              <View className="w-20 h-20 rounded-2xl overflow-hidden bg-white border border-[#F0E3EA] justify-center items-center p-1.5">
                <Image
                  source={getSafeImageSource(item.shade?.image || product.image, '')}
                  style={{ width: '90%', height: '90%' }}
                  resizeMode="contain"
                />
              </View>

              {/* Product Info & Controls Column */}
              <View className="flex-1">
                {/* Brand Tag */}
                <Text className="text-[9.5px] font-bold text-[#D81B60] uppercase tracking-wider mb-0.5">
                  {product.brandName || 'SALBEAU LUXE'}
                </Text>

                {/* Title - Full Visibility */}
                <Text className="text-xs font-bold text-[#3A2430] mb-0.5" numberOfLines={2}>
                  {product.name}
                </Text>

                {/* Shade / Category Subtitle */}
                {shade ? (
                  <View className="flex-row items-center gap-1.5 mb-2">
                    <View
                      style={{ backgroundColor: shade.hexColor || '#D81B60' }}
                      className="w-2.5 h-2.5 rounded-full border border-gray-200"
                    />
                    <Text className="text-[10px] font-bold text-violet-800">
                      {shade.name}
                    </Text>
                  </View>
                ) : (
                  <Text className="text-[10px] font-medium text-[#8C7078] mb-1.5">
                    {shadeText}
                  </Text>
                )}

                {item.purchaseOption?.optionName && (
                  <View className="self-start px-2 py-0.5 rounded-md bg-pink-50 border border-pink-200 mb-1.5">
                    <Text className="text-[9.5px] font-bold text-[#D81B60]">
                      {item.purchaseOption.optionName}
                      {Number(item.purchaseOption.quantityIncluded || 1) > 1
                        ? ` (${item.purchaseOption.quantityIncluded} ${item.purchaseOption.unit || 'units'})`
                        : ''}
                    </Text>
                  </View>
                )}

                {/* Scratched MRP, Discounted Price & Stepper Row */}
                <View className="flex-row items-center justify-between">
                  <View className="flex-col">
                    <Text className="text-[9.5px] font-semibold text-[#8C7078] line-through">
                      MRP ₹{originalMrp}
                    </Text>
                    <Text className="text-sm font-extrabold text-[#D81B60]">
                      ₹{rolePrice}
                    </Text>
                  </View>

                  {/* Non-Overlapping Stepper Pill */}
                  <View className="flex-row items-center border border-[#F5A8C0] rounded-full px-2 py-1 bg-white gap-1 shadow-2xs">
                    <TouchableOpacity
                      onPress={() => updateCartQuantity(cartItemId, quantity - 1)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      activeOpacity={0.65}
                      className="w-6 h-6 rounded-full bg-white items-center justify-center border border-[#FCE4EC]"
                    >
                      <Ionicons name="remove" size={12} color="#D81B60" />
                    </TouchableOpacity>

                    <Text className="text-xs font-extrabold text-[#3A2430] px-2 min-w-[20px] text-center">
                      {quantity}
                    </Text>

                    <TouchableOpacity
                      onPress={() => updateCartQuantity(cartItemId, quantity + 1)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      activeOpacity={0.65}
                      className="w-6 h-6 rounded-full bg-white items-center justify-center border border-[#FCE4EC]"
                    >
                      <Ionicons name="add" size={12} color="#D81B60" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </View>
          );
        })}

        {/* ── COMPLETE YOUR ORDER ✨ (AUTOMATIC ADD-ONS) ── */}
        {cartAddOns.length > 0 && (
          <View className="bg-white rounded-3xl border border-[#FCE4EC] py-4 mb-4 shadow-2xs">
            <View className="px-4 flex-row items-center justify-between mb-3">
              <View className="flex-row items-center gap-1.5">
                <View className="w-6 h-6 rounded-lg bg-white items-center justify-center border border-[#FCE4EC]">
                  <Ionicons name="sparkles" size={13} color="#D81B60" />
                </View>
                <View>
                  <Text className="text-xs font-black text-[#3A2430] uppercase tracking-wide">
                    Complete Your Order ✨
                  </Text>
                  <Text className="text-[9.5px] text-[#8C7078]">
                    Complementary additions based on your bag
                  </Text>
                </View>
              </View>
              <View className="bg-white px-2 py-0.5 rounded-full border border-[#FCE4EC]">
                <Text className="text-[10px] font-bold text-[#D81B60]">{cartAddOns.length}</Text>
              </View>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled"
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16 }}
              className="flex-row"
            >
              {cartAddOns.map((p) => {
                const subItems = getSafeProductShades(p);
                const pPrice = getRolePrice(p, userRole, subItems[0] || null, 1);
                const pMrp = p.mrp > pPrice ? Number(p.mrp) : Math.round(pPrice * 1.25);

                return (
                  <View
                    key={p.id}
                    className="w-36 mr-3 bg-white border border-[#FCE4EC] rounded-2xl p-2.5 shadow-2xs flex-col justify-between"
                  >
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => {
                        setSelectedProduct(p);
                        setCurrentScreen('product');
                      }}
                      className="relative w-full h-24 rounded-xl overflow-hidden mb-1.5 bg-white border border-[#F0E3EA] items-center justify-center p-1.5"
                    >
                      <Image
                        source={getSafeImageSource(subItems[0]?.image || p.image, '')}
                        style={{ width: '90%', height: '90%' }}
                        resizeMode="contain"
                      />
                      {subItems.length > 1 && (
                        <View className="absolute bottom-1 right-1 bg-black/60 px-1.5 py-0.5 rounded-md flex-row items-center gap-1">
                          <Ionicons name="color-palette" size={9} color="#FFF" />
                          <Text className="text-[8.5px] font-bold text-white">{subItems.length}</Text>
                        </View>
                      )}
                    </TouchableOpacity>

                    <View className="flex-1">
                      <Text className="text-[8.5px] font-extrabold text-[#D81B60] uppercase tracking-wider" numberOfLines={1}>
                        {p.brandName || p.category || 'Salbeau'}
                      </Text>
                      <Text className="text-[11px] font-bold text-[#3A2430] leading-tight mb-1" numberOfLines={2}>
                        {p.name}
                      </Text>

                      {(() => {
                        const genuineSubItems = (subItems || []).filter(s => s && s.name && !['default', 'default shade', 'standard', 'standard formulation', 'n/a', 'non-shade', 'n/a (non-shade)', 'default variant'].includes(String(s.name).trim().toLowerCase()));
                        if (genuineSubItems.length > 1) {
                          return (
                            <Text className="text-[9px] font-semibold text-violet-700 bg-violet-50 px-1.5 py-0.5 rounded border border-violet-100 mb-1.5 self-start">
                              Shades Available
                            </Text>
                          );
                        } else if (genuineSubItems.length === 1) {
                          return (
                            <Text className="text-[9px] font-medium text-[#8C7078] mb-1.5" numberOfLines={1}>
                              Shade: {genuineSubItems[0].name}
                            </Text>
                          );
                        } else {
                          return (
                            <Text className="text-[9px] font-medium text-[#8C7078] mb-1.5" numberOfLines={1}>
                              {p.category || 'Standard formulation'}
                            </Text>
                          );
                        }
                      })()}

                      <View className="flex-row items-baseline gap-1 mb-2">
                        <Text className="text-xs font-black text-[#D81B60]">₹{pPrice}</Text>
                        {pMrp > pPrice && (
                          <Text className="text-[9px] text-[#8C7078] line-through">₹{pMrp}</Text>
                        )}
                      </View>
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => handleAddOnPress(p)}
                      className="w-full py-1.5 rounded-xl bg-[#D81B60] active:bg-[#C2185B] flex-row items-center justify-center gap-1 shadow-2xs"
                    >
                      <Ionicons name="add" size={12} color="#FFFFFF" />
                      <Text className="text-[10px] font-black text-white">
                        {subItems.length > 1 ? '+ Select' : '+ Add'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Order Payment Details Summary Card */}
        <View className="bg-white rounded-3xl border border-[#FCE4EC] p-4 mb-4 shadow-2xs">
          <Text className="text-sm font-extrabold text-[#3A2430] mb-3">
            Order Payment Details
          </Text>

          <View className="space-y-2">
            <View className="flex-row justify-between items-center mb-2">
              <Text className="text-xs font-medium text-[#8C7078]">MRP Total</Text>
              <Text className="text-xs font-semibold text-[#8C7078] line-through">₹{mrpTotal}</Text>
            </View>

            <View className="flex-row justify-between items-center mb-2">
              <Text className="text-xs font-medium text-[#8C7078]">Tier Discount Savings</Text>
              <Text className="text-xs font-extrabold text-[#2E7D32]">-₹{productSavings}</Text>
            </View>


            <View className="flex-row justify-between items-center mb-2">
              <View>
                <Text className="text-xs font-medium text-[#8C7078]">Delivery Charges</Text>
                {bagTotal < freeThreshold && (
                  <Text className="text-[10px] text-pink-500 font-bold">
                    Add ₹{freeThreshold - bagTotal} more for FREE delivery
                  </Text>
                )}
              </View>
              <Text className={`text-xs font-extrabold ${isFreeDelivery ? 'text-[#2E7D32]' : 'text-slate-900'}`}>
                {isFreeDelivery ? 'FREE' : `₹${deliveryFee}`}
              </Text>
            </View>

            <View className="border-b border-[#FCE4EC] my-1" />

            <View className="flex-row justify-between items-center pt-1">
              <Text className="text-sm font-extrabold text-[#3A2430]">Total Payable</Text>
              <Text className="text-base font-black text-[#D81B60]">₹{totalPayable}</Text>
            </View>

            {/* Savings Banner Pill */}
            {totalSavings > 0 && (
              <View className="bg-white border border-[#FCE4EC] p-2.5 rounded-2xl items-center justify-center mt-3">
                <Text className="text-xs font-extrabold text-[#D81B60]">
                  🎉 You are saving ₹{totalSavings} on this order!
                </Text>
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Action Bar */}
      <View className="absolute bottom-12 left-0 right-0 bg-white border-t border-[#FCE4EC] px-4 py-3 flex-row items-center justify-between shadow-lg">
        <View className="flex-col">
          <Text className="text-[10px] font-bold text-[#8C7078]">Grand Total</Text>
          <Text className="text-base font-black text-[#D81B60]">₹{totalPayable}</Text>
        </View>

        <TouchableOpacity
          onPress={handleProceedToCheckout}
          className={`rounded-full py-3.5 px-6 flex-1 ml-4 items-center shadow-md ${isStoreClosed || isBelowMinOrder ? 'bg-gray-400' : 'bg-[#D81B60]'}`}
        >
          <Text className="text-xs font-extrabold text-white uppercase tracking-wider">
            {isStoreClosed ? 'Store Paused' : (isBelowMinOrder ? `Min Order ₹${minOrder}` : 'Proceed to Checkout')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Floating Success Toast */}
      {addedToastMessage && (
        <View style={{ top: 56 }} className="absolute left-4 right-4 z-50 bg-[#3A2430] py-2.5 px-4 rounded-2xl flex-row items-center justify-between shadow-2xl border border-[#D81B60]/40">
          <View className="flex-row items-center gap-2 flex-1 mr-2">
            <Ionicons name="sparkles" size={16} color="#FCE4EC" />
            <Text className="text-white text-xs font-bold" numberOfLines={1}>
              {addedToastMessage}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setAddedToastMessage(null)}>
            <Ionicons name="close-circle" size={18} color="#FCE4EC" />
          </TouchableOpacity>
        </View>
      )}

      {/* Quick Shade Selection Modal */}
      {quickShadeModalItem && (
        <Modal
          transparent
          visible={Boolean(quickShadeModalItem)}
          animationType="slide"
          onRequestClose={() => setQuickShadeModalItem(null)}
        >
          <View className="flex-1 bg-black/60 justify-end">
            <View className="bg-white rounded-t-3xl border-t border-[#FCE4EC] p-5 shadow-2xl max-h-[80%]">
              {/* Modal Header */}
              <View className="flex-row items-center justify-between pb-3 border-b border-[#FCE4EC]">
                <View className="flex-row items-center gap-2">
                  <View className="w-8 h-8 rounded-full bg-white items-center justify-center border border-[#FCE4EC]">
                    <Ionicons name="sparkles" size={15} color="#D81B60" />
                  </View>
                  <View>
                    <Text className="text-xs font-black text-[#3A2430] uppercase">Select Your Shade</Text>
                    <Text className="text-[10px] text-[#8C7078] max-w-[220px]" numberOfLines={1}>
                      {quickShadeModalItem.name}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => setQuickShadeModalItem(null)}
                  className="w-8 h-8 rounded-full bg-gray-100 items-center justify-center"
                >
                  <Ionicons name="close" size={18} color="#3A2430" />
                </TouchableOpacity>
              </View>

              {/* Selected Shade Preview */}
              {selectedQuickShade && (
                <View className="flex-row items-center gap-3 bg-white p-3 rounded-2xl border border-[#F0E3EA] my-3">
                  <View className="w-12 h-12 rounded-xl bg-white border border-[#F0E3EA] overflow-hidden items-center justify-center p-1">
                    <Image
                      source={getSafeImageSource(selectedQuickShade.image || quickShadeModalItem.image, '')}
                      style={{ width: '90%', height: '90%' }}
                      resizeMode="contain"
                    />
                  </View>
                  <View className="flex-1">
                    <View className="flex-row items-center gap-1.5">
                      {selectedQuickShade.hexColor && (
                        <View
                          style={{ backgroundColor: selectedQuickShade.hexColor }}
                          className="w-3.5 h-3.5 rounded-full border border-white shadow-2xs"
                        />
                      )}
                      <Text className="text-xs font-extrabold text-[#3A2430]">
                        {selectedQuickShade.name}
                      </Text>
                    </View>
                    <Text className="text-sm font-black text-[#D81B60] mt-0.5">
                      ₹{getRolePrice(quickShadeModalItem, userRole, selectedQuickShade, 1)}
                    </Text>
                  </View>
                </View>
              )}

              {/* Shades Horizontal List */}
              <Text className="text-[10px] font-black text-[#8C7078] uppercase tracking-wider mb-2">
                Available Options
              </Text>
              <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} className="flex-row mb-4">
                {getSafeProductShades(quickShadeModalItem).map((shade, idx) => {
                  const isSel = selectedQuickShade && (selectedQuickShade.id === shade.id || selectedQuickShade.name === shade.name);
                  const sPrice = getRolePrice(quickShadeModalItem, userRole, shade, 1);
                  return (
                    <TouchableOpacity
                      key={shade.id || idx}
                      activeOpacity={0.85}
                      onPress={() => setSelectedQuickShade(shade)}
                      className={`mr-2.5 p-2 rounded-2xl border items-center w-24 ${
                        isSel ? 'bg-white border-[#D81B60]' : 'bg-white border-[#FCE4EC]'
                      }`}
                    >
                      <View className="relative w-16 h-16 rounded-xl overflow-hidden mb-1 bg-white border border-[#F0E3EA] items-center justify-center p-1">
                        <Image
                          source={getSafeImageSource(shade.image || quickShadeModalItem.image, '')}
                          style={{ width: '90%', height: '90%' }}
                          resizeMode="contain"
                        />
                        {shade.hexColor && (
                          <View
                            style={{ backgroundColor: shade.hexColor }}
                            className="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full border border-white"
                          />
                        )}
                        {isSel && (
                          <View className="absolute top-1 left-1 bg-[#D81B60] w-4 h-4 rounded-full items-center justify-center">
                            <Ionicons name="checkmark" size={10} color="#FFF" />
                          </View>
                        )}
                      </View>
                      <Text className={`text-[10px] font-bold text-center ${isSel ? 'text-[#D81B60]' : 'text-[#3A2430]'}`} numberOfLines={1}>
                        {shade.name}
                      </Text>
                      <Text className="text-[10px] font-black text-[#D81B60] mt-0.5">₹{sPrice}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Confirm Button */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleConfirmQuickShadeAdd}
                className="w-full py-3.5 rounded-2xl bg-[#D81B60] items-center justify-center shadow-md flex-row gap-2"
              >
                <Ionicons name="bag-add" size={16} color="#FFFFFF" />
                <Text className="text-xs font-black text-white uppercase tracking-wider">
                  Add {selectedQuickShade ? selectedQuickShade.name : 'Selected'} To Bag • ₹{getRolePrice(quickShadeModalItem, userRole, selectedQuickShade, 1)}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
};
