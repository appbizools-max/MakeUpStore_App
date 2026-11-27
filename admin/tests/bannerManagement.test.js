import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BANNER_LAYERS,
  MAX_BANNERS_PER_LAYER,
  DESTINATION_TYPES,
  DEFAULT_CENTRAL_BANNERS,
  DEFAULT_HOME_MERCHANDISING_SECTIONS,
  computeBannerLifecycleStatus,
  isBannerVisibleForAudience,
  normalizeBannerRecord,
  validateLayerCapacity
} from '../src/services/bannerManagementService.js';
import {
  groupBannersByLayer,
  extractActiveBogoOffers,
  calculateBogoCartSavings
} from '../../app/src/utils/bannerFilterUtils.js';

const NOW_MS = new Date('2026-11-27T12:00:00Z').getTime();

const TEST_BANNERS = [
  normalizeBannerRecord({ id: 'b_hero_b2b', name: 'Salon Wholesale', layer: 'hero', audience: 'b2b', displayOrder: 1, isActive: true, status: 'published' }),
  normalizeBannerRecord({ id: 'b_hero_b2c', name: 'Retail Glow', layer: 'hero', audience: 'b2c', displayOrder: 2, isActive: true, status: 'published' }),
  normalizeBannerRecord({ id: 'b_promo_both', name: 'Diwali BOGO', layer: 'promotional', audience: 'both', displayOrder: 1, isActive: true, status: 'published', destinationType: 'BOGO', offerConfig: { offerType: 'bogo', offerTitle: 'Buy 1 Get 1 Lipstick', buyQty: 1, getQty: 1 } }),
  normalizeBannerRecord({ id: 'b_cat', name: 'Skin Care', layer: 'category', audience: 'both', displayOrder: 1, isActive: true, status: 'published' }),
  normalizeBannerRecord({ id: 'b_small', name: 'Mini Deals', layer: 'small_promo', audience: 'b2c', displayOrder: 1, isActive: true, status: 'published' }),
  normalizeBannerRecord({ id: 'b_feat', name: 'Pro Studio', layer: 'featured', audience: 'b2b', displayOrder: 1, isActive: true, status: 'published' }),
  normalizeBannerRecord({ id: 'b_sched', name: 'Future Sale', layer: 'hero', audience: 'both', startDate: '2026-12-01', isActive: true, status: 'published' }),
  normalizeBannerRecord({ id: 'b_exp', name: 'Old Sale', layer: 'hero', audience: 'both', endDate: '2026-11-01', isActive: true, status: 'published' }),
  normalizeBannerRecord({ id: 'b_draft', name: 'Draft Banner', layer: 'hero', audience: 'both', isActive: true, status: 'draft' })
];

describe('Salbeau 5-Layer Banner Management & BOGO Suite', () => {
  it('1. Defines all 5 configurable banner layers with recommended dimensions', () => {
    assert.equal(BANNER_LAYERS.length, 5);
    assert.deepEqual(
      BANNER_LAYERS.map(l => l.id),
      ['hero', 'promotional', 'category', 'small_promo', 'featured']
    );
  });

  it('2. Scheduling lifecycle accurately classifies active, scheduled, expired, and draft banners', () => {
    assert.equal(computeBannerLifecycleStatus(TEST_BANNERS[0], NOW_MS), 'active');
    assert.equal(computeBannerLifecycleStatus(TEST_BANNERS[6], NOW_MS), 'scheduled');
    assert.equal(computeBannerLifecycleStatus(TEST_BANNERS[7], NOW_MS), 'expired');
    assert.equal(computeBannerLifecycleStatus(TEST_BANNERS[8], NOW_MS), 'draft');
  });

  it('3. Audience targeting shows B2B+Shared to Salons and hides B2C-only banners', () => {
    assert.equal(isBannerVisibleForAudience(TEST_BANNERS[0], 'salon', NOW_MS), true);
    assert.equal(isBannerVisibleForAudience(TEST_BANNERS[1], 'salon', NOW_MS), false);
    assert.equal(isBannerVisibleForAudience(TEST_BANNERS[2], 'salon', NOW_MS), true);

    const b2bLayers = groupBannersByLayer(TEST_BANNERS, 'salon', NOW_MS);
    assert.equal(b2bLayers.hero.length, 1);
    assert.equal(b2bLayers.hero[0].id, 'b_hero_b2b');
    assert.equal(b2bLayers.small_promo.length, 0);
    assert.equal(b2bLayers.featured.length, 1);
  });

  it('4. Audience targeting shows B2C+Shared to General users and hides B2B-only banners', () => {
    const b2cLayers = groupBannersByLayer(TEST_BANNERS, 'general', NOW_MS);
    assert.equal(b2cLayers.hero.length, 1);
    assert.equal(b2cLayers.hero[0].id, 'b_hero_b2c');
    assert.equal(b2cLayers.promotional.length, 1);
    assert.equal(b2cLayers.category.length, 1);
    assert.equal(b2cLayers.small_promo.length, 1);
    assert.equal(b2cLayers.featured.length, 0);
  });

  it('5. BOGO Offer Extraction & Real Cart Savings Calculation', () => {
    const offers = extractActiveBogoOffers(TEST_BANNERS, 'general', NOW_MS);
    assert.equal(offers.length, 1);
    assert.equal(offers[0].title, 'Buy 1 Get 1 Lipstick');

    const cart = [{ product: { id: 'p1', generalPrice: 500 }, quantity: 2, unitPrice: 500 }];
    const savings = calculateBogoCartSavings(cart, offers);
    assert.equal(savings.totalDiscount, 500);
    assert.equal(savings.appliedOffers[0].freeUnits, 1);
  });

  it('6. Supports unlimited banners per layer, 15 dynamic click targets, and zero hardcoded seed banners', () => {
    assert.equal(MAX_BANNERS_PER_LAYER, Infinity);
    assert.deepEqual(DEFAULT_CENTRAL_BANNERS, []);
    assert.equal(DESTINATION_TYPES.length, 15);
    assert.ok(DEFAULT_HOME_MERCHANDISING_SECTIONS.length >= 10);

    const eightHeroBanners = Array.from({ length: 8 }, (_, i) =>
      normalizeBannerRecord({ id: `h_${i}`, name: `Hero ${i}`, layer: 'hero', audience: 'both', isActive: true, status: 'published', displayOrder: i + 1 })
    );
    const cap = validateLayerCapacity(eightHeroBanners, 'hero');
    assert.equal(cap.isFull, false);
    assert.equal(cap.count, 8);

    const grouped = groupBannersByLayer(eightHeroBanners, 'general', NOW_MS);
    assert.equal(grouped.hero.length, 8);
  });
});
