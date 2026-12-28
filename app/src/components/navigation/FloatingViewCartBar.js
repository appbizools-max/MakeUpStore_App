import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';

const HIDDEN_CART_BAR_SCREENS = new Set([
  'splash',
  'onboarding',
  'login',
  'otp',
  'complete_profile',
  'b2b_registration',
  'b2b_verification',
  'verification_status',
  'cart',
  'checkout',
  'confirmation',
  'product',
  'product_detail',
  'staff_login',
  'delivery_dashboard',
  'upi_payment_status'
]);

export const FloatingViewCartBar = ({ isKeyboardVisible = false }) => {
  const {
    currentScreen,
    setCurrentScreen,
    isRestoringSession,
    cart = [],
    updateCartQuantity,
    userRole,
    getRolePrice,
  } = useApp();

  const totalCartQuantity = Array.isArray(cart)
    ? cart.reduce((sum, item) => sum + Math.max(0, Number(item?.quantity) || 1), 0)
    : 0;

  const totalCartPrice = Array.isArray(cart)
    ? cart.reduce((sum, item) => {
        const qty = Math.max(0, Number(item?.quantity) || 1);
        const prod = item?.product || item;
        const unitPrice = Number(
          item?.unitPrice ??
          item?.price ??
          item?.shade?.mrp_override ??
          item?.selectedShade?.mrp_override ??
          (getRolePrice && prod ? getRolePrice(prod, userRole) : 0) ??
          prod?.mrp ??
          0
        );
        return sum + (unitPrice * qty);
      }, 0)
    : 0;

  const isVisible =
    !isRestoringSession &&
    !isKeyboardVisible &&
    totalCartQuantity > 0 &&
    !HIDDEN_CART_BAR_SCREENS.has(currentScreen);

  const slideY = useRef(new Animated.Value(28)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const pulseScale = useRef(new Animated.Value(1)).current;
  const prevQtyRef = useRef(totalCartQuantity);

  useEffect(() => {
    if (isVisible) {
      Animated.parallel([
        Animated.spring(slideY, {
          toValue: 0,
          friction: 9,
          tension: 110,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();

      if (prevQtyRef.current !== totalCartQuantity && prevQtyRef.current > 0) {
        pulseScale.setValue(0.97);
        Animated.spring(pulseScale, {
          toValue: 1,
          friction: 6,
          tension: 160,
          useNativeDriver: true,
        }).start();
      }
    } else {
      slideY.setValue(28);
      opacityAnim.setValue(0);
    }
    prevQtyRef.current = totalCartQuantity;
  }, [isVisible, totalCartQuantity, slideY, opacityAnim, pulseScale]);

  if (!isVisible) {
    return null;
  }

  const activeCartItem = Array.isArray(cart) && cart.length > 0 ? cart[cart.length - 1] : null;
  const activeItemId = activeCartItem?.id || activeCartItem?.product?.id || activeCartItem?.productId;
  const activeItemName = activeCartItem?.product?.name || activeCartItem?.name || '';
  const activeItemQty = Number(activeCartItem?.quantity || 0);
  const formattedPrice = Number(totalCartPrice || 0).toFixed(2).replace(/\.00$/, '');

  return (
    <Animated.View
      style={{
        position: 'absolute',
        bottom: 8,
        left: 14,
        right: 14,
        zIndex: 50,
        opacity: opacityAnim,
        transform: [{ translateY: slideY }, { scale: pulseScale }],
        backgroundColor: '#D81B60',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.18)',
        shadowColor: '#880E4F',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.32,
        shadowRadius: 12,
        elevation: 8,
        paddingHorizontal: 12,
        paddingVertical: 9,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
      }}
    >
      {/* Left: Icon + Item Count / Total + Active Item Name */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1, minWidth: 0 }}>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            backgroundColor: 'rgba(255,255,255,0.18)',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Ionicons name="bag-handle" size={16} color="#FFFFFF" />
        </View>

        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '900', letterSpacing: 0.2 }}
            numberOfLines={1}
          >
            {totalCartQuantity} {totalCartQuantity === 1 ? 'Item' : 'Items'} • ₹{formattedPrice}
          </Text>
          {Boolean(activeItemName) && (
            <Text
              style={{ color: 'rgba(255,255,255,0.86)', fontSize: 10, fontWeight: '600', marginTop: 1 }}
              numberOfLines={1}
            >
              {activeItemName}
            </Text>
          )}
        </View>
      </View>

      {/* Right: Quantity Stepper + View Cart CTA */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        {Boolean(activeItemId && updateCartQuantity && activeItemQty > 0) && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: 'rgba(255,255,255,0.18)',
              borderRadius: 10,
              height: 30,
              paddingHorizontal: 3,
            }}
          >
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => updateCartQuantity(activeItemId, activeItemQty - 1)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 4 }}
              style={{
                width: 24,
                height: 24,
                borderRadius: 7,
                backgroundColor: 'rgba(255,255,255,0.2)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              accessibilityLabel="Decrease quantity"
            >
              <Ionicons name="remove" size={13} color="#FFFFFF" />
            </TouchableOpacity>

            <Text
              style={{
                color: '#FFFFFF',
                fontSize: 11.5,
                fontWeight: '900',
                paddingHorizontal: 7,
                minWidth: 20,
                textAlign: 'center',
              }}
            >
              {activeItemQty}
            </Text>

            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => updateCartQuantity(activeItemId, activeItemQty + 1)}
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 6 }}
              style={{
                width: 24,
                height: 24,
                borderRadius: 7,
                backgroundColor: 'rgba(255,255,255,0.2)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              accessibilityLabel="Increase quantity"
            >
              <Ionicons name="add" size={13} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => setCurrentScreen('cart')}
          style={{
            backgroundColor: '#FFFFFF',
            height: 30,
            paddingHorizontal: 11,
            borderRadius: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.1,
            shadowRadius: 2,
            elevation: 2,
          }}
        >
          <Text
            style={{
              color: '#D81B60',
              fontSize: 11,
              fontWeight: '900',
              letterSpacing: 0.4,
            }}
          >
            View Cart
          </Text>
          <Ionicons name="arrow-forward" size={12} color="#D81B60" />
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
};

export default FloatingViewCartBar;
