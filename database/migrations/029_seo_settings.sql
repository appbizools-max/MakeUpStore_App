-- ============================================================================
-- MIGRATION 029: Enterprise SEO Management Settings
-- Stores global, page-level, entity-level (category/subcategory/product/brand),
-- and sitemap SEO configurations in public.seo_settings.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.seo_settings (
  id TEXT PRIMARY KEY DEFAULT 'global',
  global_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  page_configs JSONB NOT NULL DEFAULT '{}'::jsonb,
  entity_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  sitemap_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.seo_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read seo_settings" ON public.seo_settings;
CREATE POLICY "Public read seo_settings"
  ON public.seo_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admin write seo_settings" ON public.seo_settings;
CREATE POLICY "Admin write seo_settings"
  ON public.seo_settings FOR ALL
  USING (true)
  WITH CHECK (true);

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
