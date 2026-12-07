-- ============================================================================
-- 08_seed_data.sql
-- Essential Master & Reference Configuration Only (No Dummy/Test Data)
-- ============================================================================

-- Global SEO Configuration default
INSERT INTO public.seo_settings (id, global_config, page_configs, entity_overrides, sitemap_config)
VALUES (
  'global',
  '{
    "siteName": "Salbeau",
    "defaultTitle": "Salbeau — Your Beauty. Your Choice. Your Salbeau.",
    "defaultDescription": "Discover authentic beauty, skincare, makeup, haircare, fragrance and personal care products across top brands on the Salbeau platform.",
    "defaultKeywords": "Salbeau, beauty shopping app, makeup, skincare, haircare, fragrance, personal care, beauty brands, B2B salon supplies",
    "siteUrl": "https://salbeau.com",
    "defaultOgImage": "/Logo.png",
    "twitterHandle": "@salbeaubeauty",
    "defaultRobots": "index, follow"
  }'::jsonb,
  '{}'::jsonb,
  '{"categories": {}, "subcategories": {}, "products": {}, "brands": {}}'::jsonb,
  '{"includeCategories": true, "includeBrands": true, "includeProducts": true, "defaultChangeFreq": "weekly", "defaultPriority": "0.8"}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- Default Store Identity & Delivery Settings
INSERT INTO public.store_settings (key, value)
VALUES (
  'store_identity',
  '{"storeName": "Salbeau", "currency": "INR", "currencySymbol": "₹", "deliveryModel": "free"}'::jsonb
)
ON CONFLICT (key) DO NOTHING;

-- Default Role Pricing Rules
INSERT INTO public.pricing_rules (id, role, discount_percentage, min_order_amount, is_active, rules)
VALUES
  ('rule_general', 'general', 0, 0, TRUE, '{"label": "General Retail"}'::jsonb),
  ('rule_salon', 'salon', 0, 0, TRUE, '{"label": "Salon B2B", "requiresVerification": true}'::jsonb),
  ('rule_makeup_artist', 'makeup_artist', 0, 0, TRUE, '{"label": "Makeup Artist B2B", "requiresVerification": true}'::jsonb),
  ('rule_beautician', 'beautician', 0, 0, TRUE, '{"label": "Beautician B2B", "requiresVerification": true}'::jsonb)
ON CONFLICT (id) DO NOTHING;
