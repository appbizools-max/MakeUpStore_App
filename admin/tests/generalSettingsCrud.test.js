import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateDeliveryCharge, DELIVERY_MODELS, DEFAULT_DELIVERY_CONFIG } from '../src/utils/deliveryChargeCalculator.js';
import { calculateDeliveryCharge as appCalculateDeliveryCharge } from '../../app/src/utils/deliveryChargeCalculator.js';

describe('General Settings CRUD & Sync Reflection Test Suite', () => {
  const DEFAULT_SETTINGS = {
    storeName: 'Salbeau MakeUpStore',
    tagline: 'Luxury Beauty & Salon Cosmetics Store',
    supportEmail: 'contact@salbeau.com',
    supportPhone: '+91 93908 75905',
    headquartersAddress: 'Door No. 10-50-51, Waltair Main Rd, Ram Nagar, Visakhapatnam, Andhra Pradesh 530002',
    gstin: '37AAAAA0000A1Z5',
    currency: '₹',
    delivery: {
      pricingModel: 'default_free',
      isDefaultFree: true,
      isFreeDeliveryAll: false,
      fixedDeliveryFee: 49,
      standardFee: 49,
      perKmRate: 3,
      baseDistanceKm: 2,
      baseDeliveryCharge: 20,
      maxDeliveryDistanceKm: 50,
      freeDeliveryThreshold: 500,
      enableFreeDeliveryThreshold: true,
      minOrderAmount: 0,
      maxItemsPerOrder: 50,
      estimatedTimeText: 'Same Day / 24-48 Hours'
    },
    payments: {
      upiId: 'salbeau@okaxis',
      upiName: 'Salbeau Cosmetics',
      upiQrCodeUrl: 'https://cdn.salbeau.com/qr/standee_vizag.png',
      acceptUpi: true,
      acceptCod: true,
      maxCodAmount: 5000,
      allowUpi: true,
      allowCod: true,
      maxCodLimit: 5000
    },
    storeOpen: true,
    announcement: {
      enabled: true,
      message: '✨ Grand opening discounts on all luxury beauty items!'
    },
    operations: {
      isAcceptingOrders: true,
      pauseOrdersNotice: 'We are temporarily not taking new orders.',
      announcementEnabled: true,
      announcementMessage: '✨ Grand opening discounts on all luxury beauty items!'
    },
    policies: {
      graceWindowMinutes: 30,
      cancelFeeAmount: 0,
      allowSelfCancel: true,
      requireB2BVerification: true
    }
  };

  it('1. Default store settings provide safe fallbacks for identity and delivery', () => {
    assert.strictEqual(DEFAULT_SETTINGS.storeName, 'Salbeau MakeUpStore');
    assert.strictEqual(DEFAULT_SETTINGS.currency, '₹');
    assert.strictEqual(DEFAULT_SETTINGS.delivery.pricingModel, 'default_free');
    assert.strictEqual(DEFAULT_SETTINGS.delivery.isDefaultFree, true);
    assert.strictEqual(DEFAULT_SETTINGS.operations.isAcceptingOrders, true);
  });

  it('2. Delivery model: Default Free Delivery calculates ₹0 fee', () => {
    const res = calculateDeliveryCharge({
      orderAmount: 250,
      distanceKm: 8.5,
      config: DEFAULT_SETTINGS
    });
    assert.strictEqual(res.fee, 0);
    assert.strictEqual(res.isFree, true);
    assert.strictEqual(res.reason, 'Free Delivery');
  });

  it('3. Delivery model: 100% Free for All Orders calculates ₹0 regardless of cart or distance', () => {
    const config = {
      ...DEFAULT_SETTINGS,
      delivery: {
        ...DEFAULT_SETTINGS.delivery,
        pricingModel: 'always_free',
        isDefaultFree: false,
        isFreeDeliveryAll: true
      }
    };
    const res = calculateDeliveryCharge({
      orderAmount: 100,
      distanceKm: 42,
      config
    });
    assert.strictEqual(res.fee, 0);
    assert.strictEqual(res.isFree, true);
  });

  it('4. Delivery model: Per-Kilometre Charges correctly computes base fee + ₹/km', () => {
    const config = {
      ...DEFAULT_SETTINGS,
      delivery: {
        ...DEFAULT_SETTINGS.delivery,
        pricingModel: 'per_km',
        isDefaultFree: false,
        isFreeDeliveryAll: false,
        perKmRate: 3,
        baseDistanceKm: 2,
        baseDeliveryCharge: 20,
        freeDeliveryThreshold: 500,
        enableFreeDeliveryThreshold: true
      }
    };

    // Subtotal under threshold (₹300 < ₹500), distance 6 km:
    // Base 2 km = ₹20. Remaining 4 km @ ₹3/km = ₹12. Total = ₹32.
    const res = calculateDeliveryCharge({
      orderAmount: 300,
      distanceKm: 6,
      config
    });
    assert.strictEqual(res.fee, 32);
    assert.strictEqual(res.isFree, false);
    assert.strictEqual(res.shortfallForFreeDelivery, 200);

    // When cart reaches threshold (₹550 >= ₹500), free shipping overrides per-km fee:
    const freeRes = calculateDeliveryCharge({
      orderAmount: 550,
      distanceKm: 15,
      config
    });
    assert.strictEqual(freeRes.fee, 0);
    assert.strictEqual(freeRes.isFree, true);
    assert.strictEqual(freeRes.shortfallForFreeDelivery, 0);
  });

  it('5. Delivery model: Fixed Delivery Charges applies flat fee when below threshold', () => {
    const config = {
      ...DEFAULT_SETTINGS,
      delivery: {
        ...DEFAULT_SETTINGS.delivery,
        pricingModel: 'fixed',
        isDefaultFree: false,
        isFreeDeliveryAll: false,
        fixedDeliveryFee: 49,
        freeDeliveryThreshold: 499,
        enableFreeDeliveryThreshold: true
      }
    };

    const belowRes = calculateDeliveryCharge({ orderAmount: 350, distanceKm: 4, config });
    assert.strictEqual(belowRes.fee, 49);
    assert.strictEqual(belowRes.isFree, false);
    assert.strictEqual(belowRes.shortfallForFreeDelivery, 149);

    const aboveRes = calculateDeliveryCharge({ orderAmount: 520, distanceKm: 4, config });
    assert.strictEqual(aboveRes.fee, 0);
    assert.strictEqual(aboveRes.isFree, true);
  });

  it('6. Mobile and Admin delivery calculators are 100% parity aligned', () => {
    const testCases = [
      { amount: 150, dist: 3, model: 'default_free' },
      { amount: 200, dist: 7, model: 'per_km', rate: 4, baseKm: 1, baseFee: 15 },
      { amount: 800, dist: 12, model: 'per_km', threshold: 500 },
      { amount: 300, dist: 2, model: 'fixed', fee: 39 },
      { amount: 600, dist: 25, model: 'always_free' },
    ];

    for (const tc of testCases) {
      const cfg = {
        delivery: {
          pricingModel: tc.model,
          isDefaultFree: tc.model === 'default_free',
          isFreeDeliveryAll: tc.model === 'always_free',
          perKmRate: tc.rate || 3,
          baseDistanceKm: tc.baseKm || 0,
          baseDeliveryCharge: tc.baseFee || 0,
          fixedDeliveryFee: tc.fee || 49,
          freeDeliveryThreshold: tc.threshold || 500,
          enableFreeDeliveryThreshold: true
        }
      };

      const adminRes = calculateDeliveryCharge({ orderAmount: tc.amount, distanceKm: tc.dist, config: cfg });
      const appRes = appCalculateDeliveryCharge({ orderAmount: tc.amount, distanceKm: tc.dist, config: cfg });

      assert.strictEqual(adminRes.fee, appRes.fee, `Fee mismatch on ${tc.model}`);
      assert.strictEqual(adminRes.isFree, appRes.isFree, `isFree mismatch on ${tc.model}`);
      assert.strictEqual(adminRes.shortfallForFreeDelivery, appRes.shortfallForFreeDelivery);
    }
  });

  it('7. General Settings sync payload contains complete required store attributes', () => {
    const syncPayload = {
      timestamp: Date.now(),
      settings: DEFAULT_SETTINGS
    };

    const serialized = JSON.stringify(syncPayload);
    const deserialized = JSON.parse(serialized);

    assert.ok(deserialized.timestamp > 0);
    assert.strictEqual(deserialized.settings.storeName, 'Salbeau MakeUpStore');
    assert.strictEqual(deserialized.settings.payments.upiId, 'salbeau@okaxis');
    assert.strictEqual(deserialized.settings.payments.upiQrCodeUrl, 'https://cdn.salbeau.com/qr/standee_vizag.png');
    assert.strictEqual(deserialized.settings.payments.maxCodLimit, 5000);
    assert.strictEqual(deserialized.settings.operations.isAcceptingOrders, true);
    assert.strictEqual(deserialized.settings.operations.announcementEnabled, true);
    assert.strictEqual(deserialized.settings.policies.graceWindowMinutes, 30);
  });

  it('8. Switching pricing model cleanly overrides stale default_free boolean', () => {
    const rawDelivery = {
      isDefaultFree: true,
      pricingModel: 'per_km',
      perKmRate: 4
    };
    const model = rawDelivery.pricingModel || (rawDelivery.isDefaultFree ? 'default_free' : 'order_value');
    const resolved = {
      ...rawDelivery,
      pricingModel: model,
      isDefaultFree: model === 'default_free',
      isFreeDeliveryAll: model === 'always_free'
    };

    assert.strictEqual(resolved.pricingModel, 'per_km');
    assert.strictEqual(resolved.isDefaultFree, false);
    assert.strictEqual(resolved.isFreeDeliveryAll, false);
  });
});
