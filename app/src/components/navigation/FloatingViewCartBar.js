import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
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
    totalCartQuantity = 0,
    totalCartPrice = 0,
    storeSettings
  } = useApp();

  if (
    isRestoringSession ||
    isKeyboardVisible ||
    totalCartQuantity <= 0 ||
    HIDDEN_CART_BAR_SCREENS.has(currentScreen)
  ) {
    return null;
  }

  return (
    <View
      style={{
        position: 'absolute',
        bottom: 8,
        left: 14,
        right: 14,
        zIndex: 50,
        backgroundColor: '#D81B60',
        shadowColor: '#D81B60',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.35,
        shadowRadius: 10,
        elevation: 8
      }}
      className="rounded-2xl px-4 py-2.5 flex-row items-center justify-between"
    >
      <View className="flex-row items-center gap-3">
        <View className="w-8 h-8 rounded-full bg-white/20 items-center justify-center">
          <Ionicons name="bag-handle" size={17} color="#FFFFFF" />
        </View>
        <View>
          <Text className="text-xs font-black text-white tracking-wide">
            {totalCartQuantity} {totalCartQuantity === 1 ? 'Item' : 'Items'} • ₹{Number(totalCartPrice || 0).toFixed(2).replace(/\.00$/, '')}
          </Text>
          <Text className="text-[10px] font-medium text-pink-100">
            Free delivery on orders above ₹{storeSettings?.delivery?.freeDeliveryThreshold ?? 499}
          </Text>
        </View>
      </View>

      <TouchableOpacity
        activeOpacity={0.88}
        onPress={() => setCurrentScreen('cart')}
        className="bg-white px-3.5 py-1.5 rounded-full flex-row items-center gap-1 shadow-xs"
      >
        <Text className="text-[11px] font-black text-[#D81B60] uppercase tracking-wider">
          View Cart
        </Text>
        <Ionicons name="arrow-forward" size={12} color="#D81B60" />
      </TouchableOpacity>
    </View>
  );
};

export default FloatingViewCartBar;
