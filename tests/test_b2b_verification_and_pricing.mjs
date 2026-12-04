import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  isUserB2BVerified,
  getEffectivePricingRole,
  validateVerificationDocumentFile
} from '../app/src/utils/b2bVerificationService.js';
import {
  calculateDynamicPrice,
  sanitizeProductPricingForRole
} from '../app/src/utils/quantityTiersUtils.js';
import {
  isB2BUserRole,
  getVisiblePurchaseOptionsForUser
} from '../app/src/utils/purchaseOptionsUtils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('1. Document upload validation allows JPG, JPEG, PNG, PDF and rejects invalid formats or >10MB', () => {
  assert.equal(validateVerificationDocumentFile({ name: 'pan.jpg', type: 'image/jpeg', size: 120000 }).valid, true);
  assert.equal(validateVerificationDocumentFile({ name: 'id.jpeg', type: 'image/jpeg', size: 220000 }).valid, true);
  assert.equal(validateVerificationDocumentFile({ name: 'gst.png', type: 'image/png', size: 320000 }).valid, true);
  assert.equal(validateVerificationDocumentFile({ name: 'license.pdf', type: 'application/pdf', size: 500000 }).valid, true);

  // Reject unsupported types
  assert.equal(validateVerificationDocumentFile({ name: 'script.exe', type: 'application/x-msdownload', size: 1000 }).valid, false);
  assert.equal(validateVerificationDocumentFile({ name: 'notes.txt', type: 'text/plain', size: 1000 }).valid, false);

  // Reject > 10MB
  assert.equal(validateVerificationDocumentFile({ name: 'huge.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 }).valid, false);
});

test('2. B2BVerificationScreen removes URL input and provides Camera, Gallery, File Manager, Preview, Replace, Delete', () => {
  const screenSrc = fs.readFileSync(path.join(ROOT, 'app/src/features/auth/B2BVerificationScreen.js'), 'utf8');
  assert.equal(screenSrc.includes('Document Image Link / URL'), false, 'Image URL input must be removed');
  assert.equal(screenSrc.includes('uploadDocUrl'), false, 'uploadDocUrl state must be removed');
  assert.equal(screenSrc.includes('handlePickFromCamera'), true, 'Camera upload handler required');
  assert.equal(screenSrc.includes('handlePickFromGallery'), true, 'Gallery upload handler required');
  assert.equal(screenSrc.includes('handlePickFromFileManager'), true, 'File Manager upload handler required');
  assert.equal(screenSrc.includes('Preview'), true, 'Preview option required');
  assert.equal(screenSrc.includes('Replace'), true, 'Replace option required');
  assert.equal(screenSrc.includes('handleRemoveDoc'), true, 'Delete option required');
});

test('3. B2B verification status gates pricing: only approved+verified+unexpired unlocks B2B role', () => {
  assert.equal(isUserB2BVerified({ role: 'general', verification_status: 'approved', b2b_verified: true }), false);
  assert.equal(getEffectivePricingRole({ role: 'general', verification_status: 'approved', b2b_verified: true }), 'general');

  for (const status of ['not_submitted', 'pending', 'submitted', 'under_review', 'rejected', 'resubmission_required', 'expired', 'suspended']) {
    const profile = { role: 'salon', verification_status: status, b2b_verified: status === 'expired' };
    assert.equal(isUserB2BVerified(profile), false, `Status ${status} must not be verified`);
    assert.equal(getEffectivePricingRole(profile), 'general', `Status ${status} must resolve to general pricing`);
  }

  // Expired timestamp must also fail
  const pastDate = new Date(Date.now() - 86400000).toISOString();
  assert.equal(isUserB2BVerified({
    role: 'salon',
    verification_status: 'approved',
    b2b_verified: true,
    verification_expires_at: pastDate
  }), false);

  // Approved & verified & not expired
  const futureDate = new Date(Date.now() + 86400000).toISOString();
  const approvedProfile = {
    role: 'artist',
    verification_status: 'approved',
    b2b_verified: true,
    verification_expires_at: futureDate
  };
  assert.equal(isUserB2BVerified(approvedProfile), true);
  assert.equal(getEffectivePricingRole(approvedProfile), 'artist');
});

test('4. sanitizeProductPricingForRole never exposes B2B prices to unverified/general customers', () => {
  const rawProduct = {
    id: 'prod_1',
    name: 'Luxe Matte Lipstick',
    brandName: 'MacPro',
    mrp: 1000,
    generalPrice: 900,
    salonPrice: 650,
    artistPrice: 600,
    beauticianPrice: 620,
    shades: [
      { id: 'sh_1', name: 'Ruby', mrp: 1000, generalPrice: 900, salonPrice: 650, artistPrice: 600, beauticianPrice: 620 }
    ],
    quantityTiers: {
      general: [{ minQty: 5, additionalDiscount: 5 }],
      salon: [{ minQty: 5, additionalDiscount: 15 }],
      artist: [{ minQty: 5, additionalDiscount: 20 }],
      beautician: [{ minQty: 5, additionalDiscount: 15 }]
    },
    purchaseOptions: [
      { id: 'po_1', optionName: 'Box of 6', b2cPrice: 5400, b2bPrice: 3600, channelAvailability: 'both' }
    ]
  };

  const sanitized = sanitizeProductPricingForRole(rawProduct, 'general');
  assert.equal(sanitized.generalPrice, 900);
  assert.equal(sanitized.salonPrice, 900);
  assert.equal(sanitized.artistPrice, 900);
  assert.equal(sanitized.beauticianPrice, 900);
  assert.equal(sanitized.shades[0].salonPrice, undefined);
  assert.equal(sanitized.shades[0].artistPrice, undefined);
  assert.deepEqual(sanitized.quantityTiers.salon, []);
  assert.deepEqual(sanitized.quantityTiers.artist, []);
  assert.equal(sanitized.purchaseOptions[0].b2bPrice, 5400);

  // Verified salon keeps real B2B pricing
  const verifiedView = sanitizeProductPricingForRole(rawProduct, 'salon');
  assert.equal(verifiedView.salonPrice, 650);
  assert.equal(verifiedView.purchaseOptions[0].b2bPrice, 3600);
});

test('5. Dynamic pricing & purchase options reflect B2B discounts only for verified B2B roles', () => {
  const product = {
    id: 'prod_2',
    name: 'HD Foundation',
    brandName: 'SalbeauPro',
    mrp: 2000,
    generalPrice: 1800,
    salonPrice: 1400,
    artistPrice: 1300,
    beauticianPrice: 1350,
    purchaseOptions: [
      { id: 'po_box', optionName: 'Studio Pack', b2cPrice: 1800, b2bPrice: 1300, channelAvailability: 'both' }
    ]
  };

  assert.equal(calculateDynamicPrice(product, 'general', null, 1), 1800);
  assert.equal(calculateDynamicPrice(product, 'salon', null, 1), 1400);
  assert.equal(calculateDynamicPrice(product, 'artist', null, 1), 1300);
  assert.equal(calculateDynamicPrice(product, 'beautician', null, 1), 1350);

  // Brand-level pricing configuration fallback when product has no explicit B2B price
  const noOverrideProduct = { id: 'prod_3', brandName: 'LuxeBrand', mrp: 1000, generalPrice: 1000 };
  const rules = { brandDiscounts: { luxebrand: { salon: 25 } }, roleDiscounts: { salon: 20 } };
  assert.equal(calculateDynamicPrice(noOverrideProduct, 'general', null, 1, rules), 1000);
  assert.equal(calculateDynamicPrice(noOverrideProduct, 'salon', null, 1, rules), 750);

  // Purchase options & artist role parity
  assert.equal(isB2BUserRole('artist'), true);
  const genOpts = getVisiblePurchaseOptionsForUser(product, 'general');
  assert.equal(genOpts[0].effectivePrice, 1800);
  assert.equal(genOpts[0].b2bPrice, 1800);

  const artistOpts = getVisiblePurchaseOptionsForUser(product, 'artist');
  assert.equal(artistOpts[0].effectivePrice, 1300);
});
