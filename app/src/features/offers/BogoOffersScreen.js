import React, { useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';

export const BogoOffersScreen = () => {
  const {
    activeBogoOffers = [],
    products = [],
    addToCart,
    setCurrentScreen,
    goBack,
    setSelectedProduct
  } = useApp();

  const eligibleProducts = useMemo(() => {
    return (products || []).filter(p => p.enabled !== false && p.status !== 'draft').slice(0, 20);
  }, [products]);

  return (
    <View style={{ flex: 1, backgroundColor: '#FFF8FA' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingVertical: 14,
          backgroundColor: '#FFFFFF',
          borderBottomWidth: 1,
          borderBottomColor: '#FCE4EC'
        }}
      >
        <TouchableOpacity
          onPress={() => (goBack ? goBack() : setCurrentScreen('home'))}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
        >
          <Ionicons name="arrow-back" size={20} color="#D81B60" />
          <Text style={{ fontSize: 16, fontWeight: '800', color: '#3A2430' }}>
            Buy 1 Get 1 &amp; Special Offers
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setCurrentScreen('cart')}>
          <Ionicons name="bag-outline" size={22} color="#D81B60" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {activeBogoOffers.length === 0 ? (
          <View
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: 18,
              padding: 24,
              alignItems: 'center',
              borderWidth: 1,
              borderColor: '#FCE4EC'
            }}
          >
            <Ionicons name="gift-outline" size={36} color="#D81B60" />
            <Text style={{ fontSize: 15, fontWeight: '700', color: '#3A2430', marginTop: 10 }}>
              No Active BOGO Campaigns Right Now
            </Text>
            <Text style={{ fontSize: 12, color: '#8C7078', marginTop: 4, textAlign: 'center' }}>
              Check back soon for Buy 1 Get 1 and special promotional beauty offers.
            </Text>
          </View>
        ) : (
          activeBogoOffers.map((offer, idx) => (
            <View
              key={offer.id || idx}
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: 20,
                borderWidth: 1,
                borderColor: '#F8BBD0',
                marginBottom: 16,
                overflow: 'hidden'
              }}
            >
              {offer.imageUrl ? (
                <Image source={{ uri: offer.imageUrl }} style={{ width: '100%', height: 150 }} resizeMode="cover" />
              ) : null}
              <View style={{ padding: 14 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: '#D81B60' }}>{offer.title}</Text>
                  <View style={{ backgroundColor: '#FCE4EC', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 }}>
                    <Text style={{ fontSize: 10, fontWeight: '800', color: '#C2477A' }}>
                      BUY {offer.buyQty} GET {offer.getQty}
                    </Text>
                  </View>
                </View>
                {offer.subtitle ? (
                  <Text style={{ fontSize: 12, color: '#3A2430', marginTop: 4 }}>{offer.subtitle}</Text>
                ) : null}
                {offer.terms ? (
                  <Text style={{ fontSize: 11, color: '#8C7078', marginTop: 6 }}>{offer.terms}</Text>
                ) : null}
                {offer.endDate ? (
                  <Text style={{ fontSize: 11, color: '#C2477A', fontWeight: '700', marginTop: 6 }}>
                    Valid until: {offer.endDate}
                  </Text>
                ) : null}
              </View>
            </View>
          ))
        )}

        <Text style={{ fontSize: 14, fontWeight: '800', color: '#3A2430', marginTop: 8, marginBottom: 10 }}>
          Eligible Offer Products
        </Text>

        {eligibleProducts.map(prod => {
          const price = Number(prod.generalPrice || prod.mrp || 0);
          return (
            <View
              key={prod.id}
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#FCE4EC',
                padding: 12,
                marginBottom: 10,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12
              }}
            >
              {prod.image ? (
                <Image source={{ uri: prod.image }} style={{ width: 56, height: 56, borderRadius: 10 }} />
              ) : (
                <View style={{ width: 56, height: 56, borderRadius: 10, backgroundColor: '#FCE4EC' }} />
              )}
              <View style={{ flex: 1 }}>
                <TouchableOpacity
                  onPress={() => {
                    if (setSelectedProduct) setSelectedProduct(prod);
                    setCurrentScreen('product_detail');
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#3A2430' }} numberOfLines={2}>
                    {prod.name}
                  </Text>
                </TouchableOpacity>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#D81B60', marginTop: 2 }}>
                  ₹{price}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => addToCart(prod, 2)}
                style={{
                  backgroundColor: '#D81B60',
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 10
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>Add BOGO (2)</Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
};

export default BogoOffersScreen;
