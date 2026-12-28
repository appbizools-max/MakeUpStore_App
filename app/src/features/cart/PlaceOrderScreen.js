import React, { useState, useMemo, useRef, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Alert, Modal, Platform, ActivityIndicator, KeyboardAvoidingView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { lookupIndianPincode, validateIndianPincode } from '../../utils/pincodeService';
import { calculateHaversineDistanceKm, geocodeAddressFree } from '../../utils/distanceUtils';

export const PlaceOrderScreen = () => {
  const {
    cart,
    userProfile,
    addresses = [],
    addAddress,
    updateAddress,
    deleteAddress,
    selectedBranch,
    activeBranch,
    placeOrder,
    setCurrentScreen,
    goBack,
    userRole,
    getRolePrice,
    getCartItemUnitPrice,
    getDeliveryFee,
    storeSettings,
    setCurrentUpiOrder
  } = useApp();

  const allowUpi = storeSettings?.payments?.allowUpi !== false && storeSettings?.payments?.acceptUpi !== false;
  const allowCod = storeSettings?.payments?.allowCod !== false && storeSettings?.payments?.acceptCod !== false;
  const maxCodLimit = Number(storeSettings?.payments?.maxCodLimit ?? storeSettings?.payments?.maxCodAmount ?? 5000);
  const isStoreClosed = storeSettings?.operations?.isAcceptingOrders === false;

  const [selectedPayment, setSelectedPayment] = useState('cod');
  const [isSummaryExpanded, setIsSummaryExpanded] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState(
    (addresses.find(a => a.isDefault) || addresses[0])?.id || 'default'
  );

  useEffect(() => {
    if (addresses.length > 0 && !addresses.some(a => a.id === selectedAddressId)) {
      const nextDefault = addresses.find(a => a.isDefault) || addresses[0];
      setSelectedAddressId(nextDefault.id);
    } else if (addresses.length === 0 && selectedAddressId !== 'default') {
      setSelectedAddressId('default');
    }
  }, [addresses, selectedAddressId]);

  // Full Screen State for Adding New Address directly on Checkout - Starts EMPTY (No mock data!)
  const [showAddModal, setShowAddModal] = useState(false);
  const [newLabel, setNewLabel] = useState('Home'); // 'Home' | 'Office' | 'Other'
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  
  // Detailed address inputs - completely empty
  const [houseNo, setHouseNo] = useState('');
  const [streetArea, setStreetArea] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [addrLat, setAddrLat] = useState(null);
  const [addrLng, setAddrLng] = useState(null);
  
  // Real Pincode Lookup States
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeStatus, setPincodeStatus] = useState(null); // 'searching' | 'found' | 'error' | null
  const [pincodeMessage, setPincodeMessage] = useState('');

  const lastLookedUpPincodeRef = useRef('');
  const pincodeDebounceRef = useRef(null);

  const openAddAddressModal = () => {
    setNewLabel('Home');
    setNewName('');
    setNewPhone('');
    setHouseNo('');
    setStreetArea('');
    setLandmark('');
    setCity('');
    setState('');
    setPincode('');
    setAddrLat(null);
    setAddrLng(null);
    setPincodeLoading(false);
    setPincodeStatus(null);
    setPincodeMessage('');
    lastLookedUpPincodeRef.current = '';
    if (pincodeDebounceRef.current) clearTimeout(pincodeDebounceRef.current);
    setShowAddModal(true);
  };

  const handlePincodeChange = (text) => {
    const cleanPin = String(text || '').replace(/\D/g, '').slice(0, 6);
    setPincode(cleanPin);

    if (cleanPin.length < 6) {
      if (pincodeStatus) {
        setPincodeStatus(null);
        setPincodeMessage('');
      }
      if (pincodeDebounceRef.current) {
        clearTimeout(pincodeDebounceRef.current);
      }
      return;
    }

    if (cleanPin === lastLookedUpPincodeRef.current) {
      return;
    }

    if (pincodeDebounceRef.current) {
      clearTimeout(pincodeDebounceRef.current);
    }

    setPincodeLoading(true);
    setPincodeStatus('searching');
    setPincodeMessage('Searching...');

    pincodeDebounceRef.current = setTimeout(async () => {
      try {
        const res = await lookupIndianPincode(cleanPin);
        lastLookedUpPincodeRef.current = cleanPin;
        setPincodeLoading(false);

        if (res.success) {
          setPincodeStatus('found');
          setPincodeMessage('✓ Address found');
          if (res.city) setCity(res.city);
          if (res.state) setState(res.state);
          if (res.locality && (!streetArea || streetArea.trim() === '')) {
            setStreetArea(res.locality);
          }
          // Note: Flat/House No. and Landmark are NEVER overwritten or reset!
        } else {
          setPincodeStatus('error');
          setPincodeMessage("We couldn't find this pincode. Please check it or enter the address manually.");
          // No mock data inserted!
        }
      } catch (err) {
        setPincodeLoading(false);
        setPincodeStatus('error');
        setPincodeMessage("We couldn't find this pincode. Please check it or enter the address manually.");
      }
    }, 300);
  };

  const [notes, setNotes] = useState('');

  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const isSubmittingRef = useRef(false);

  const { totalItemCount, mrpTotal, bagTotal } = useMemo(() => {
    let count = 0;
    let mrp = 0;
    let total = 0;
    for (const item of (cart || [])) {
      if (!item) continue;
      const qty = item.quantity || 1;
      count += qty;
      const originalMrp = Number(item.shade?.mrp || item.product?.mrp || 0);
      const rolePrice = typeof getCartItemUnitPrice === 'function' && item.product
        ? getCartItemUnitPrice(item)
        : ((typeof getRolePrice === 'function' && item.product)
          ? getRolePrice(item.product, userRole, item.shade, qty)
          : (item.product?.generalPrice || item.product?.mrp || 0));
      mrp += (originalMrp * qty);
      total += (rolePrice * qty);
    }
    return { totalItemCount: count, mrpTotal: mrp, bagTotal: total };
  }, [cart, userRole, getRolePrice, getCartItemUnitPrice]);

  // Active address object or fallback string
  const activeAddr = addresses.find(a => a.id === selectedAddressId) || addresses[0] || null;
  const selectedAddressString = activeAddr
    ? `${activeAddr.label}: ${activeAddr.text} (${activeAddr.name || userProfile?.name || 'Customer'} • ${activeAddr.phone || userProfile?.phone || ''})`
    : (userProfile?.address || '');

  // Automatically geocode selected delivery address if it has no coordinates yet
  useEffect(() => {
    if (!activeAddr || (Number.isFinite(Number(activeAddr.latitude)) && Number.isFinite(Number(activeAddr.longitude)) && activeAddr.latitude !== null)) {
      return;
    }
    let cancelled = false;
    (async () => {
      const geo = await geocodeAddressFree({
        address: activeAddr.streetArea || activeAddr.text,
        city: activeAddr.city,
        state: activeAddr.state,
        pincode: activeAddr.pincode
      });
      if (!cancelled && geo && typeof updateAddress === 'function') {
        updateAddress(activeAddr.id, { latitude: geo.latitude, longitude: geo.longitude });
      }
    })();
    return () => { cancelled = true; };
  }, [activeAddr?.id]);

  // Real Haversine distance calculation between active Branch lat/lng and Customer Address lat/lng
  const estimatedDistanceKm = useMemo(() => {
    const branchLat = activeBranch?.latitude;
    const branchLng = activeBranch?.longitude;
    const custLat = activeAddr?.latitude;
    const custLng = activeAddr?.longitude;
    const haversine = calculateHaversineDistanceKm(branchLat, branchLng, custLat, custLng);
    if (haversine !== null) {
      return haversine;
    }
    if (!activeAddr) return 4.5;
    const pin = String(activeAddr.pincode || '').trim();
    if (!pin) return 5.0;
    const pinNum = Number(pin);
    if (isNaN(pinNum)) return 5.0;
    const last2 = pinNum % 100;
    return Math.max(1.5, Math.min(25, Number((3.0 + (last2 % 15) * 0.8).toFixed(1))));
  }, [activeBranch?.latitude, activeBranch?.longitude, activeAddr]);

  const discountSavings = Math.max(0, mrpTotal - bagTotal);
  const deliveryCalc = useMemo(() => {
    if (typeof getDeliveryFee === 'function') {
      const res = getDeliveryFee(bagTotal, estimatedDistanceKm);
      if (typeof res === 'object' && res !== null) return res;
      return {
        fee: Number(res || 0),
        isFree: Number(res || 0) === 0,
        reason: Number(res || 0) === 0 ? 'FREE' : `₹${res}`,
        detailText: Number(res || 0) === 0 ? 'Free delivery' : `Delivery fee: ₹${res}`,
        shortfallForFreeDelivery: 0
      };
    }
    return { fee: 0, isFree: true, reason: 'FREE', detailText: 'Free delivery', shortfallForFreeDelivery: 0 };
  }, [getDeliveryFee, bagTotal, estimatedDistanceKm]);

  const deliveryFee = deliveryCalc.fee;
  const totalPayable = bagTotal + deliveryFee;
  const isCodExceeded = totalPayable > maxCodLimit;

  useEffect(() => {
    if (selectedPayment !== 'cod') {
      setSelectedPayment('cod');
    }
  }, [selectedPayment]);

  const handleSaveNewAddress = async () => {
    if (!newName.trim()) {
      Alert.alert('Required Field', 'Please enter recipient name.');
      return;
    }
    if (!newPhone.trim() || newPhone.trim().replace(/\D/g, '').length < 10) {
      Alert.alert('Required Field', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!pincode.trim() || pincode.trim().length !== 6) {
      Alert.alert('Required Field', 'Please enter a valid 6-digit PIN code.');
      return;
    }
    if (!city.trim()) {
      Alert.alert('Required Field', 'Please enter the city / district.');
      return;
    }
    if (!state.trim()) {
      Alert.alert('Required Field', 'Please enter the state.');
      return;
    }
    if (!houseNo.trim()) {
      Alert.alert('Required Field', 'Please enter your flat, house number, or building name.');
      return;
    }
    if (!streetArea.trim()) {
      Alert.alert('Required Field', 'Please enter your street address or locality.');
      return;
    }

    const parts = [
      houseNo.trim(),
      streetArea.trim(),
      landmark.trim() ? `Near ${landmark.trim()}` : '',
      city.trim(),
      `${state.trim()} - ${pincode.trim()}`
    ].filter(Boolean);

    const fullText = parts.join(', ');

    let finalLat = addrLat;
    let finalLng = addrLng;
    if (!Number.isFinite(Number(finalLat)) || !Number.isFinite(Number(finalLng)) || finalLat === null) {
      const geo = await geocodeAddressFree({
        address: streetArea.trim(),
        city: city.trim(),
        state: state.trim(),
        pincode: pincode.trim()
      });
      if (geo) {
        finalLat = geo.latitude;
        finalLng = geo.longitude;
      }
    }

    const created = addAddress ? addAddress({
      label: newLabel,
      name: newName.trim(),
      phone: newPhone.trim(),
      houseNo: houseNo.trim(),
      streetArea: streetArea.trim(),
      landmark: landmark.trim(),
      city: city.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      latitude: finalLat,
      longitude: finalLng,
      text: fullText
    }) : null;

    if (created && created.id) {
      setSelectedAddressId(created.id);
    }

    setShowAddModal(false);
    Alert.alert('Address Saved', `New delivery address (${newLabel}) added and selected.`);
  };

  const handleConfirmOrder = async () => {
    if (!Array.isArray(cart) || cart.length === 0 || totalItemCount <= 0) {
      Alert.alert('Empty Bag', 'Please add at least one product to your bag before placing an order.');
      return;
    }
    if (isStoreClosed) {
      Alert.alert('Store Closed / Paused', storeSettings?.operations?.pauseOrdersNotice || 'We are temporarily not taking new orders. Please check back shortly.');
      return;
    }
    if (selectedPayment === 'cod' && isCodExceeded) {
      Alert.alert('COD Limit Exceeded', `Cash on Delivery is limited to orders up to ₹${maxCodLimit}. Please select UPI payment.`);
      return;
    }
    if (isSubmittingRef.current || isPlacingOrder) return;
    isSubmittingRef.current = true;
    setIsPlacingOrder(true);

    try {
      const order = await placeOrder({
        deliveryType: 'delivery',
        address: selectedAddressString,
        addressDetails: activeAddr,
        branch: activeBranch?.name || selectedBranch,
        paymentMethod: selectedPayment,
        deliveryFee,
        deliveryBreakdown: deliveryCalc,
        distanceKm: estimatedDistanceKm,
        notes,
      });

      if (selectedPayment === 'upi') {
        if (typeof setCurrentUpiOrder === 'function') {
          setCurrentUpiOrder(order);
        }
        setCurrentScreen('upi_payment_status');
      } else {
        Alert.alert('Order Confirmed!', `Order ${order?.id || ''} placed successfully!`);
        setCurrentScreen('orders');
      }
    } catch (err) {
      console.error('Failed to place order:', err);
      Alert.alert('Order Failed', 'Could not place order. Please try again.');
    } finally {
      setIsPlacingOrder(false);
      isSubmittingRef.current = false;
    }
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets={true} contentContainerStyle={{ padding: 16, paddingBottom: 110 }} className="bg-gray-50">
      {/* Header Row with Back Button & Title */}
      <View className="flex-row items-center gap-3 mb-5 mt-1">
        <TouchableOpacity
          onPress={() => {
            if (typeof goBack === 'function') goBack();
            else setCurrentScreen('cart');
          }}
          className="w-9 h-9 rounded-2xl bg-white border border-gray-200 items-center justify-center shadow-xs"
        >
          <Ionicons name="chevron-back" size={18} color="#D81B60" />
        </TouchableOpacity>
        <Text className="text-xl font-black text-slate-900 tracking-tight">Checkout</Text>
      </View>

      {/* Delivery Address Options Card Box */}
      <View className="bg-white rounded-2xl border border-gray-200 p-4 mb-4 shadow-xs">
        <View className="flex-row justify-between items-center mb-3.5">
          <Text className="text-xs font-black text-slate-900 uppercase tracking-wider">Select Delivery Address</Text>
          <TouchableOpacity
            onPress={openAddAddressModal}
            className="flex-row items-center gap-1 bg-gray-900 px-2.5 py-1 rounded-lg shadow-2xs"
          >
            <Ionicons name="add" size={14} color="#FFFFFF" />
            <Text className="text-[11px] font-bold text-white">+ Add New</Text>
          </TouchableOpacity>
        </View>

        {/* Address Options Box List */}
        <View className="space-y-3">
          {addresses.map((item) => {
            const isSelected = selectedAddressId === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => setSelectedAddressId(item.id)}
                className={`p-3.5 rounded-xl border transition-all ${
                  isSelected
                    ? 'border-gray-900 bg-gray-50 shadow-2xs'
                    : 'border-gray-200 bg-white'
                }`}
              >
                <View className="flex-row items-start gap-3">
                  <Ionicons
                    name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                    size={20}
                    color={isSelected ? "#1E293B" : "#94A3B8"}
                    style={{ marginTop: 2 }}
                  />
                  <View className="flex-1">
                    <View className="flex-row items-center justify-between mb-1">
                      <View className="flex-row items-center gap-2">
                        <View className="bg-gray-100 border border-gray-300 px-2 py-0.5 rounded-md">
                          <Text className="text-[10px] font-black text-gray-800 uppercase">
                            {item.label || 'Home'}
                          </Text>
                        </View>
                        {item.isDefault && (
                          <Text className="text-[9px] font-bold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200">
                            DEFAULT
                          </Text>
                        )}
                      </View>
                      {Boolean(deleteAddress) && (
                        <TouchableOpacity
                          onPress={(e) => {
                            e?.stopPropagation?.();
                            Alert.alert(
                              'Delete Address',
                              'Are you sure you want to delete this delivery address?',
                              [
                                { text: 'Cancel', style: 'cancel' },
                                {
                                  text: 'Delete',
                                  style: 'destructive',
                                  onPress: () => deleteAddress(item.id)
                                }
                              ]
                            );
                          }}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          className="p-1 rounded-lg bg-red-50 border border-red-200"
                          accessibilityLabel="Delete address"
                        >
                          <Ionicons name="trash-outline" size={14} color="#DC2626" />
                        </TouchableOpacity>
                      )}
                    </View>
                    <Text className="text-xs font-semibold text-slate-800 leading-relaxed">
                      {item.text}
                    </Text>
                    <Text className="text-[11px] font-bold text-slate-500 mt-1.5">
                      {item.name || userProfile?.name} • {item.phone || userProfile?.phone}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}

          {/* Fallback Option if addresses list is empty */}
          {addresses.length === 0 && (
            <TouchableOpacity
              onPress={() => setSelectedAddressId('default')}
              className="p-3.5 rounded-xl border border-gray-900 bg-gray-50"
            >
              <View className="flex-row items-start gap-3">
                <Ionicons name="checkmark-circle" size={20} color="#1E293B" style={{ marginTop: 2 }} />
                <View className="flex-1">
                  <Text className="text-xs font-bold text-slate-900 mb-0.5">
                    {userProfile?.name || 'Customer'}
                  </Text>
                  <Text className="text-xs font-medium text-slate-600 leading-relaxed">
                    {userProfile?.address || 'No address provided'}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Order Summary Accordion Card Box */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => setIsSummaryExpanded(!isSummaryExpanded)}
        className="bg-white rounded-2xl border border-gray-200 p-3.5 mb-4 flex-row items-center justify-between shadow-xs"
      >
        <View className="flex-row items-center gap-2.5">
          <Ionicons name="bag-handle-outline" size={17} color="#1E293B" />
          <Text className="text-xs font-bold text-slate-900">
            Order Summary ({totalItemCount} Items)
          </Text>
        </View>
        <Ionicons
          name={isSummaryExpanded ? "chevron-up" : "chevron-down"}
          size={16}
          color="#64748B"
        />
      </TouchableOpacity>

      {/* Expanded Order Items Preview */}
      {isSummaryExpanded && (
        <View className="bg-white border border-gray-200 rounded-2xl p-3 mb-4 space-y-2">
          {(cart || []).map((item, idx) => {
            if (!item) return null;
            const product = item.product || {};
            const quantity = item.quantity || 1;
            const shade = item.shade;
            const itemId = item.id || (shade ? `${product.id || idx}_${shade.id || shade.name}` : (product.id || idx));
            const rolePrice = typeof getCartItemUnitPrice === 'function' && item.product
              ? getCartItemUnitPrice(item)
              : ((typeof getRolePrice === 'function' && item.product)
                ? getRolePrice(product, userRole, shade, quantity)
                : (product.generalPrice || product.mrp || 0));
            return (
              <View key={itemId} className="flex-row items-center justify-between py-1 border-b border-gray-100 last:border-b-0">
                <Text className="text-xs font-semibold text-slate-800 flex-1" numberOfLines={1}>
                  {product.name || 'Item'}{shade ? ` (${shade.name || shade.title || 'Shade'})` : ''} x {quantity}
                </Text>
                <Text className="text-xs font-bold text-slate-900 ml-2">₹{rolePrice * quantity}</Text>
              </View>
            );
          })}
        </View>
      )}

      {/* Payment Method Options Box */}
      <View className="bg-white rounded-2xl border border-gray-200 p-4 mb-4 shadow-xs">
        <Text className="text-xs font-black text-slate-900 uppercase tracking-wider mb-3">
          Select Payment Method
        </Text>

        {/* Cash on Delivery (COD) */}
        <TouchableOpacity
          activeOpacity={isCodExceeded ? 1 : 0.8}
          disabled={isCodExceeded}
          onPress={() => !isCodExceeded && setSelectedPayment('cod')}
          className={`p-3.5 rounded-xl border flex-row items-center justify-between ${
            isCodExceeded
              ? 'bg-gray-100/70 border-gray-200 opacity-60'
              : 'bg-pink-50/80 border-pink-400'
          }`}
        >
          <View className="flex-row items-center gap-3 flex-1">
            <View className={`w-9 h-9 rounded-xl items-center justify-center border shadow-2xs ${
              !isCodExceeded ? 'bg-pink-100 border-pink-300' : 'bg-white border-gray-200'
            }`}>
              <Ionicons name="cash-outline" size={18} color={!isCodExceeded ? '#D81B60' : '#64748B'} />
            </View>
            <View className="flex-col flex-1">
              <Text className="text-xs font-black text-slate-900">Cash on Delivery (COD)</Text>
              <Text className="text-[10px] font-medium text-slate-500 mt-0.5">
                {isCodExceeded
                  ? `Not available (Orders over ₹${maxCodLimit.toLocaleString('en-IN')})`
                  : 'Pay in cash upon doorstep delivery'}
              </Text>
            </View>
          </View>
          <Ionicons
            name={!isCodExceeded ? 'radio-button-on' : 'radio-button-off'}
            size={20}
            color={!isCodExceeded ? '#D81B60' : '#94A3B8'}
          />
        </TouchableOpacity>
      </View>

      {/* Payment Totals Breakdown Card Box */}
      <View className="bg-white rounded-2xl border border-gray-200 p-4 mb-5 shadow-xs">
        <View className="space-y-2">
          {discountSavings > 0 ? (
            <>
              <View className="flex-row justify-between items-center mb-1">
                <Text className="text-xs font-medium text-slate-500">Item Total (MRP)</Text>
                <Text className="text-xs font-semibold text-slate-400 line-through">₹{mrpTotal}</Text>
              </View>
              <View className="flex-row justify-between items-center mb-1">
                <Text className="text-xs font-medium text-slate-500">Discount Savings</Text>
                <Text className="text-xs font-extrabold text-emerald-600">-₹{discountSavings}</Text>
              </View>
              <View className="flex-row justify-between items-center mb-1">
                <Text className="text-xs font-medium text-slate-500">Subtotal</Text>
                <Text className="text-xs font-extrabold text-slate-900">₹{bagTotal}</Text>
              </View>
            </>
          ) : (
            <View className="flex-row justify-between items-center mb-1">
              <Text className="text-xs font-medium text-slate-500">Item Total</Text>
              <Text className="text-xs font-extrabold text-slate-900">₹{bagTotal}</Text>
            </View>
          )}

          <View className="flex-row justify-between items-start mb-1">
            <View className="flex-1 pr-2">
              <Text className="text-xs font-medium text-slate-500">Delivery Charges</Text>
              {deliveryCalc.detailText ? (
                <Text className="text-[10px] font-medium text-slate-400 mt-0.5">
                  {deliveryCalc.detailText}
                </Text>
              ) : null}
            </View>
            <View className="items-end">
              <Text className={`text-xs font-extrabold ${deliveryFee === 0 ? 'text-emerald-600' : 'text-slate-900'}`}>
                {deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`}
              </Text>
              {deliveryCalc.reason && deliveryFee === 0 ? (
                <Text className="text-[9.5px] font-bold text-emerald-600 mt-0.5">{deliveryCalc.reason}</Text>
              ) : null}
            </View>
          </View>

          {deliveryCalc.shortfallForFreeDelivery > 0 && (
            <View className="bg-pink-50/80 border border-pink-200/60 rounded-xl p-2 my-1 flex-row items-center gap-1.5">
              <Ionicons name="sparkles" size={12} color="#D81B60" />
              <Text className="text-[10px] font-bold text-[#D81B60]">
                Add ₹{deliveryCalc.shortfallForFreeDelivery} more to enjoy FREE Delivery!
              </Text>
            </View>
          )}

          <View className="border-b border-gray-200 my-1" />

          <View className="flex-row justify-between items-center pt-1">
            <Text className="text-sm font-black text-slate-900">Grand Total</Text>
            <Text className="text-base font-black text-[#D81B60]">₹{totalPayable}</Text>
          </View>
        </View>
      </View>

      {/* Store Paused Banner */}
      {isStoreClosed && (
        <View className="bg-amber-500 rounded-2xl p-4 mb-4 flex-row items-center gap-2.5 shadow-xs">
          <Ionicons name="pause-circle" size={20} color="#FFFFFF" />
          <Text className="flex-1 text-xs font-bold text-white leading-4">
            {storeSettings?.operations?.pauseOrdersNotice || 'We are temporarily not taking new orders. Please check back shortly.'}
          </Text>
        </View>
      )}

      {/* Place Order Button (hidden when no items are in cart) */}
      {(!Array.isArray(cart) || cart.length === 0 || totalItemCount <= 0) ? (
        <View className="bg-white rounded-2xl border border-gray-200 p-4 mb-6 items-center">
          <Text className="text-xs font-bold text-slate-600 mb-2.5">
            Your bag is empty. Add products to place an order.
          </Text>
          <TouchableOpacity
            onPress={() => setCurrentScreen('home')}
            className="bg-[#D81B60] rounded-xl py-2.5 px-5 items-center"
          >
            <Text className="text-xs font-black text-white uppercase tracking-wider">
              Browse Products
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          onPress={handleConfirmOrder}
          disabled={isPlacingOrder || isStoreClosed}
          className={`rounded-xl py-3.5 px-5 items-center shadow-md mb-6 active:opacity-90 ${
            isStoreClosed ? 'bg-gray-400' : (isPlacingOrder ? 'bg-[#D81B60]/70' : 'bg-[#D81B60]')
          }`}
        >
          {isPlacingOrder ? (
            <View className="flex-row items-center gap-2">
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text className="text-xs font-black text-white uppercase tracking-wider">
                PLACING ORDER...
              </Text>
            </View>
          ) : (
            <Text className="text-xs font-black text-white uppercase tracking-wider">
              {isStoreClosed ? 'STORE CURRENTLY PAUSED' : `PLACE ORDER • ₹${totalPayable}`}
            </Text>
          )}
        </TouchableOpacity>
      )}

      {/* FULL SCREEN Add New Address Modal */}
      <Modal
        visible={showAddModal}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setShowAddModal(false)}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 bg-gray-50">
          {/* Top Fixed Clean Header with Back Button */}
          <View className="bg-white px-4 pt-12 pb-3 border-b border-gray-200 flex-row items-center gap-3 shadow-xs">
            <TouchableOpacity
              onPress={() => setShowAddModal(false)}
              className="w-9 h-9 rounded-xl bg-gray-100 border border-gray-200 items-center justify-center"
            >
              <Ionicons name="chevron-back" size={18} color="#D81B60" />
            </TouchableOpacity>
            <View>
              <Text className="text-base font-black text-slate-900 tracking-tight">Add Delivery Address</Text>
              <Text className="text-[11px] font-medium text-slate-500">Enter shipping address details</Text>
            </View>
          </View>

          {/* ScrollView with docked footer below so keyboard never hides fields */}
          <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets={true} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
            {/* Address Tag Selector */}
            <View className="bg-white rounded-2xl border border-gray-200 p-4 mb-4 shadow-xs">
              <Text className="text-xs font-black text-slate-900 uppercase tracking-wider mb-2.5">
                Save Address As
              </Text>
              <View className="flex-row gap-2.5">
                {[
                  { id: 'Home', icon: 'home-outline' },
                  { id: 'Office', icon: 'briefcase-outline' },
                  { id: 'Other', icon: 'location-outline' }
                ].map((item) => {
                  const isSelected = newLabel === item.id;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => setNewLabel(item.id)}
                      className={`flex-1 py-2 px-2.5 rounded-xl border items-center flex-row justify-center gap-1.5 ${
                        isSelected
                          ? 'bg-[#D81B60] border-[#D81B60] shadow-2xs'
                          : 'bg-white border-gray-200'
                      }`}
                    >
                      <Ionicons
                        name={item.icon}
                        size={15}
                        color={isSelected ? '#FFFFFF' : '#475569'}
                      />
                      <Text className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-slate-700'}`}>
                        {item.id}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Recipient Details Card Box - Slim Compact Box Height (34px) with Clean Gap */}
            {/* Recipient Details Card Box */}
            <View className="bg-white rounded-2xl border border-gray-200 p-4 mb-4 shadow-xs">
              <Text className="text-xs font-black text-slate-900 uppercase tracking-wider mb-4">
                Recipient Contact
              </Text>

              {/* Recipient Name */}
              <View style={{ marginBottom: 16 }}>
                <Text className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Full Name *
                </Text>
                <View
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderWidth: 1,
                    height: 46,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <Ionicons name="person-outline" size={16} color="#D81B60" />
                  <TextInput
                    value={newName}
                    onChangeText={setNewName}
                    placeholder="Recipient Full Name"
                    placeholderTextColor="#94A3B8"
                    style={{ color: '#1E293B', flex: 1, height: '100%', fontSize: 13, fontWeight: '700', paddingVertical: 0 }}
                  />
                </View>
              </View>

              {/* Mobile Phone Number */}
              <View style={{ marginBottom: 4 }}>
                <Text className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Mobile Phone Number *
                </Text>
                <View
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderWidth: 1,
                    height: 46,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <Ionicons name="call-outline" size={16} color="#D81B60" />
                  <TextInput
                    value={newPhone}
                    onChangeText={setNewPhone}
                    keyboardType="phone-pad"
                    placeholder="+91 10-digit mobile number"
                    placeholderTextColor="#94A3B8"
                    style={{ color: '#1E293B', flex: 1, height: '100%', fontSize: 13, fontWeight: '700', paddingVertical: 0 }}
                  />
                </View>
              </View>
            </View>

            {/* Address Location Card Box */}
            <View className="bg-white rounded-2xl border border-gray-200 p-4 mb-4 shadow-xs">
              <Text className="text-xs font-black text-slate-900 uppercase tracking-wider mb-4">
                Location Details
              </Text>

              {/* 1. PINCODE * (Trigger with real API lookup & status) */}
              <View style={{ marginBottom: 16 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <Text className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    PINCODE *
                  </Text>
                  {pincodeLoading && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <ActivityIndicator size="small" color="#D81B60" />
                      <Text style={{ color: '#D81B60', fontSize: 11, fontWeight: '700' }}>
                        Searching...
                      </Text>
                    </View>
                  )}
                  {!pincodeLoading && pincodeStatus === 'found' && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                      <Ionicons name="checkmark-circle" size={14} color="#16A34A" />
                      <Text style={{ color: '#16A34A', fontSize: 11, fontWeight: '700' }}>
                        ✓ Address found
                      </Text>
                    </View>
                  )}
                </View>

                <View
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderColor: pincodeStatus === 'error' ? '#EF4444' : (pincodeStatus === 'found' ? '#16A34A' : '#E2E8F0'),
                    borderWidth: 1,
                    height: 46,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <Ionicons name="pin-outline" size={16} color="#D81B60" />
                  <TextInput
                    value={pincode}
                    onChangeText={handlePincodeChange}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="Enter 6-digit Pincode"
                    placeholderTextColor="#94A3B8"
                    style={{ color: '#1E293B', flex: 1, height: '100%', fontSize: 13, fontWeight: '700', paddingVertical: 0 }}
                  />
                </View>
                {pincodeStatus === 'error' && (
                  <Text style={{ color: '#DC2626', fontSize: 11, fontWeight: '600', marginTop: 4 }}>
                    {pincodeMessage || "We couldn't find this pincode. Please check it or enter the address manually."}
                  </Text>
                )}
              </View>

              {/* 2. CITY * */}
              <View style={{ marginBottom: 16 }}>
                <Text className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  CITY *
                </Text>
                <View
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderWidth: 1,
                    height: 46,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <Ionicons name="location-sharp" size={16} color="#D81B60" />
                  <TextInput
                    value={city}
                    onChangeText={setCity}
                    placeholder="City / District"
                    placeholderTextColor="#94A3B8"
                    style={{ color: '#1E293B', flex: 1, height: '100%', fontSize: 13, fontWeight: '700', paddingVertical: 0 }}
                  />
                </View>
              </View>

              {/* 3. STATE * */}
              <View style={{ marginBottom: 16 }}>
                <Text className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  STATE *
                </Text>
                <View
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderWidth: 1,
                    height: 46,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <Ionicons name="map-outline" size={16} color="#D81B60" />
                  <TextInput
                    value={state}
                    onChangeText={setState}
                    placeholder="State"
                    placeholderTextColor="#94A3B8"
                    style={{ color: '#1E293B', flex: 1, height: '100%', fontSize: 13, fontWeight: '700', paddingVertical: 0 }}
                  />
                </View>
              </View>

              {/* 4. STREET / AREA * */}
              <View style={{ marginBottom: 16 }}>
                <Text className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  STREET / AREA *
                </Text>
                <View
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderWidth: 1,
                    height: 46,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <Ionicons name="navigate-outline" size={16} color="#D81B60" />
                  <TextInput
                    value={streetArea}
                    onChangeText={setStreetArea}
                    placeholder="Street, Locality, Area, Sector"
                    placeholderTextColor="#94A3B8"
                    style={{ color: '#1E293B', flex: 1, height: '100%', fontSize: 13, fontWeight: '700', paddingVertical: 0 }}
                  />
                </View>
              </View>

              {/* 5. FLAT / HOUSE NO. * */}
              <View style={{ marginBottom: 16 }}>
                <Text className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  FLAT / HOUSE NO. *
                </Text>
                <View
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderWidth: 1,
                    height: 46,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <Ionicons name="business-outline" size={16} color="#D81B60" />
                  <TextInput
                    value={houseNo}
                    onChangeText={setHouseNo}
                    placeholder="Flat, House No., Building Name"
                    placeholderTextColor="#94A3B8"
                    style={{ color: '#1E293B', flex: 1, height: '100%', fontSize: 13, fontWeight: '700', paddingVertical: 0 }}
                  />
                </View>
              </View>

              {/* 6. LANDMARK (OPTIONAL) */}
              <View style={{ marginBottom: 4 }}>
                <Text className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  LANDMARK (OPTIONAL)
                </Text>
                <View
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderWidth: 1,
                    height: 46,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <Ionicons name="compass-outline" size={16} color="#D81B60" />
                  <TextInput
                    value={landmark}
                    onChangeText={setLandmark}
                    placeholder="e.g. Near BDA Complex or Metro Station"
                    placeholderTextColor="#94A3B8"
                    style={{ color: '#1E293B', flex: 1, height: '100%', fontSize: 13, fontWeight: '700', paddingVertical: 0 }}
                  />
                </View>
              </View>
            </View>
          </ScrollView>

          {/* Docked Bottom Action Bar (moves cleanly above keyboard inside KeyboardAvoidingView) */}
          <View
            style={{ paddingBottom: Platform.OS === 'ios' ? 24 : 16 }}
            className="bg-white border-t border-gray-200 px-4 pt-3 shadow-lg"
          >
            <TouchableOpacity
              onPress={handleSaveNewAddress}
              className="bg-[#D81B60] rounded-xl py-3.5 px-5 items-center shadow-md active:opacity-90 flex-row justify-center gap-2"
            >
              <Ionicons name="checkmark-circle" size={17} color="#FFFFFF" />
              <Text className="text-xs font-black text-white uppercase tracking-wider">
                SAVE & DELIVER TO THIS ADDRESS
              </Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
};
