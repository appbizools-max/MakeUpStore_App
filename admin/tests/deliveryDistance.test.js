import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateHaversineDistanceKm } from '../src/utils/distanceUtils.js';
import { calculateDeliveryCharge } from '../src/utils/deliveryChargeCalculator.js';
import { calculateHaversineDistanceKm as mobileHaversine } from '../../app/src/utils/distanceUtils.js';
import { calculateDeliveryCharge as mobileDeliveryCharge } from '../../app/src/utils/deliveryChargeCalculator.js';

test('calculateHaversineDistanceKm returns 0 for identical coordinates and null for missing coords', () => {
  assert.equal(calculateHaversineDistanceKm(17.4326, 78.4071, 17.4326, 78.4071), 0);
  assert.equal(calculateHaversineDistanceKm(null, 78.4071, 17.4326, 78.4071), null);
  assert.equal(calculateHaversineDistanceKm('', '', 17.4326, 78.4071), null);
  assert.equal(mobileHaversine(17.4326, 78.4071, 17.4326, 78.4071), 0);
});

test('calculateHaversineDistanceKm computes accurate km distance between branch and customer address', () => {
  // Jubilee Hills (17.4326, 78.4071) to Madhapur (17.4486, 78.3908) ~ 2.5 km
  const km = calculateHaversineDistanceKm(17.4326, 78.4071, 17.4486, 78.3908);
  assert.ok(km >= 2.0 && km <= 3.0, `Expected ~2.5 km, got ${km}`);
  assert.equal(km, mobileHaversine(17.4326, 78.4071, 17.4486, 78.3908));
});

test('calculateDeliveryCharge recalculates per_km fee when customer switches address', () => {
  const config = {
    delivery: {
      pricingModel: 'per_km',
      isDefaultFree: false,
      isFreeDeliveryAll: false,
      enableFreeDeliveryThreshold: false,
      baseDistanceKm: 2,
      baseDeliveryCharge: 0,
      perKmRate: 10
    }
  };

  // Address 1: within 2 km free distance (1.5 km) -> ₹0
  const nearRes = calculateDeliveryCharge({ orderAmount: 300, distanceKm: 1.5, config });
  assert.equal(nearRes.fee, 0);
  assert.equal(nearRes.isFree, true);

  // Address 2: 6.5 km away -> (6.5 - 2) * 10 = ₹45
  const farRes = calculateDeliveryCharge({ orderAmount: 300, distanceKm: 6.5, config });
  assert.equal(farRes.fee, 45);
  assert.equal(farRes.isFree, false);

  // Mobile parity
  const mobileFar = mobileDeliveryCharge({ orderAmount: 300, distanceKm: 6.5, config });
  assert.equal(mobileFar.fee, 45);
});

test('Visakhapatnam primary branch (17.71911, 83.31130) calculates accurate local delivery distances', () => {
  // Waltair Main Rd (17.71911, 83.31130) to Dwaraka Nagar (17.7294, 83.3095) ~ 1.2 km
  const nearVizag = calculateHaversineDistanceKm(17.71911, 83.31130, 17.7294, 83.3095);
  assert.ok(nearVizag >= 0.8 && nearVizag <= 1.8, `Expected ~1.2 km, got ${nearVizag}`);

  // Waltair Main Rd (17.71911, 83.31130) to MVP Colony (17.7413, 83.3347) ~ 3.5 km
  const mvpVizag = calculateHaversineDistanceKm(17.71911, 83.31130, 17.7413, 83.3347);
  assert.ok(mvpVizag >= 2.8 && mvpVizag <= 4.2, `Expected ~3.5 km, got ${mvpVizag}`);
});
