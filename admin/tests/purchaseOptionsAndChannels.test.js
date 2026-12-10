import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PURCHASE_OPTION_PRESETS,
  CHANNEL_OPTIONS,
  isB2BUserRole,
  normalizePurchaseOption,
  isProductVisibleInChannel,
  getVisiblePurchaseOptionsForUser,
  validatePurchaseQuantity,
  calculateOptionTotalPrice
} from '../src/utils/purchaseOptionsEngine.js';
import {
  isProductVisibleInChannel as mobileIsVisible,
  getVisiblePurchaseOptionsForUser as mobileGetVisibleOptions
} from '../../app/src/utils/purchaseOptionsUtils.js';
import { getCartKey } from '../../app/src/utils/cartKeyUtils.js';

test('PURCHASE_OPTION_PRESETS includes all 17 flexible purchase formats including Pack of 4', () => {
  assert.equal(PURCHASE_OPTION_PRESETS.length, 17);
  const ids = new Set(PURCHASE_OPTION_PRESETS.map(p => p.id));
  for (const expected of [
    'single_piece', 'single_unit', 'single_pack', 'pack_2', 'pack_3', 'pack_4',
    'pack_5', 'pack_10', 'multipack', 'box', 'carton', 'case',
    'bundle', 'combo', 'set', 'kit', 'custom'
  ]) {
    assert.ok(ids.has(expected), `Missing preset: ${expected}`);
  }
});

test('calculateOptionTotalPrice computes unit price * units per pack/box accurately', () => {
  assert.equal(calculateOptionTotalPrice(250, 1), 250);
  assert.equal(calculateOptionTotalPrice(250, 4), 1000);
  assert.equal(calculateOptionTotalPrice(199.5, 12), 2394);
});

test('CHANNEL_OPTIONS supports both, b2b, and b2c', () => {
  const vals = CHANNEL_OPTIONS.map(c => c.id);
  assert.deepEqual(vals, ['both', 'b2b', 'b2c']);
});

test('isB2BUserRole identifies salon, makeup_artist, and beautician vs general', () => {
  assert.equal(isB2BUserRole('salon'), true);
  assert.equal(isB2BUserRole('makeup_artist'), true);
  assert.equal(isB2BUserRole('beautician'), true);
  assert.equal(isB2BUserRole('general'), false);
  assert.equal(isB2BUserRole(''), false);
});

test('isProductVisibleInChannel filters products accurately for B2B and B2C', () => {
  const bothProd = { channelVisibility: 'both' };
  const b2bOnly = { channelVisibility: 'b2b' };
  const b2cOnly = { channelVisibility: 'b2c' };

  assert.equal(isProductVisibleInChannel(bothProd, 'general'), true);
  assert.equal(isProductVisibleInChannel(bothProd, 'salon'), true);
  assert.equal(isProductVisibleInChannel(b2bOnly, 'salon'), true);
  assert.equal(isProductVisibleInChannel(b2bOnly, 'general'), false);
  assert.equal(isProductVisibleInChannel(b2cOnly, 'general'), true);
  assert.equal(isProductVisibleInChannel(b2cOnly, 'makeup_artist'), false);

  // Mobile utility parity
  assert.equal(mobileIsVisible(b2bOnly, 'beautician'), true);
  assert.equal(mobileIsVisible(b2bOnly, 'general'), false);
  assert.equal(mobileIsVisible(b2cOnly, 'general'), true);
});

test('getVisiblePurchaseOptionsForUser filters by channel and applies B2B vs B2C pricing', () => {
  const product = {
    id: 'p_1',
    purchaseOptions: [
      normalizePurchaseOption({
        id: 'opt_single',
        optionType: 'single_piece',
        optionName: 'Single Piece',
        quantityIncluded: 1,
        unit: 'piece',
        b2cPrice: 499,
        b2bPrice: 420,
        channelAvailability: 'both'
      }),
      normalizePurchaseOption({
        id: 'opt_carton',
        optionType: 'carton',
        optionName: 'Master Carton (24 Pcs)',
        quantityIncluded: 24,
        unit: 'pieces',
        b2cPrice: 11500,
        b2bPrice: 8900,
        channelAvailability: 'b2b',
        minPurchaseQty: 2,
        qtyMultiple: 2
      }),
      normalizePurchaseOption({
        id: 'opt_combo',
        optionType: 'combo',
        optionName: 'Festive B2C Combo',
        quantityIncluded: 2,
        unit: 'pieces',
        b2cPrice: 899,
        b2bPrice: 850,
        channelAvailability: 'b2c'
      })
    ]
  };

  const b2cOpts = getVisiblePurchaseOptionsForUser(product, 'general');
  assert.equal(b2cOpts.length, 2);
  assert.deepEqual(b2cOpts.map(o => o.id), ['opt_single', 'opt_combo']);
  assert.equal(b2cOpts[0].effectivePrice, 499);

  const b2bOpts = getVisiblePurchaseOptionsForUser(product, 'salon');
  assert.equal(b2bOpts.length, 2);
  assert.deepEqual(b2bOpts.map(o => o.id), ['opt_single', 'opt_carton']);
  assert.equal(b2bOpts[1].effectivePrice, 8900);

  const mobileB2b = mobileGetVisibleOptions(product, 'salon');
  assert.equal(mobileB2b.length, 2);
  assert.equal(mobileB2b[1].effectivePrice, 8900);
});

test('validatePurchaseQuantity enforces minPurchaseQty and qtyMultiple', () => {
  const opt = { minPurchaseQty: 2, qtyMultiple: 2 };
  assert.equal(validatePurchaseQuantity(opt, 1).valid, false);
  assert.equal(validatePurchaseQuantity(opt, 3).valid, false);
  assert.equal(validatePurchaseQuantity(opt, 2).valid, true);
  assert.equal(validatePurchaseQuantity(opt, 4).valid, true);
});

test('getCartKey generates collision-free keys across shade and purchaseOption', () => {
  const k1 = getCartKey('p1', { name: 'Ruby' }, { id: 'opt_single' });
  const k2 = getCartKey('p1', { name: 'Ruby' }, { id: 'opt_box' });
  assert.notEqual(k1, k2);
  assert.equal(k1, 'p1_Ruby_opt_opt_single');
  assert.equal(k2, 'p1_Ruby_opt_opt_box');
});
