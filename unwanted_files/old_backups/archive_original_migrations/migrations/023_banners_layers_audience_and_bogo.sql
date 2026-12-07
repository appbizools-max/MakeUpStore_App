-- ==============================================================================
-- SALBEAU ENTERPRISE BANNER MANAGEMENT (5 LAYERS, B2B/B2C) & BOGO OFFERS
-- Migration: 023_banners_layers_audience_and_bogo.sql
-- ==============================================================================

BEGIN;

-- 1. Extend public.home_banners with layers, audience targeting, scheduling & offer metadata
ALTER TABLE public.home_banners
ADD COLUMN IF NOT EXISTS name TEXT,
ADD COLUMN IF NOT EXISTS description TEXT,
ADD COLUMN IF NOT EXISTS layer TEXT DEFAULT 'hero',
ADD COLUMN IF NOT EXISTS audience TEXT DEFAULT 'both',
ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'published',
ADD COLUMN IF NOT EXISTS start_time TEXT DEFAULT '00:00',
ADD COLUMN IF NOT EXISTS end_time TEXT DEFAULT '23:59',
ADD COLUMN IF NOT EXISTS autoplay BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS autoplay_duration INTEGER DEFAULT 3600,
ADD COLUMN IF NOT EXISTS show_pagination BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS category_id TEXT,
ADD COLUMN IF NOT EXISTS subcategory_id TEXT,
ADD COLUMN IF NOT EXISTS brand_id TEXT,
ADD COLUMN IF NOT EXISTS product_id TEXT,
ADD COLUMN IF NOT EXISTS custom_url TEXT,
ADD COLUMN IF NOT EXISTS offer_config JSONB DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_home_banners_audience ON public.home_banners(audience);
CREATE INDEX IF NOT EXISTS idx_home_banners_layer ON public.home_banners(layer);
CREATE INDEX IF NOT EXISTS idx_home_banners_status ON public.home_banners(status);

-- 2. Create public.bogo_offers for Buy 1 Get 1 & Promotional Campaign Rules
CREATE TABLE IF NOT EXISTS public.bogo_offers (
    id TEXT PRIMARY KEY,
    banner_id TEXT,
    title TEXT NOT NULL,
    offer_type TEXT NOT NULL DEFAULT 'bogo', -- 'bogo', 'buy_2_get_1', 'percent_discount', 'flat_discount', 'other'
    buy_qty INTEGER DEFAULT 1,
    get_qty INTEGER DEFAULT 1,
    discount_percent NUMERIC(5,2) DEFAULT 0,
    discount_flat NUMERIC(10,2) DEFAULT 0,
    audience TEXT DEFAULT 'both',
    applicable_product_ids JSONB DEFAULT '[]'::jsonb,
    applicable_category_ids JSONB DEFAULT '[]'::jsonb,
    applicable_brand_ids JSONB DEFAULT '[]'::jsonb,
    terms TEXT,
    start_date TIMESTAMPTZ,
    end_date TIMESTAMPTZ,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bogo_active ON public.bogo_offers(is_active);
CREATE INDEX IF NOT EXISTS idx_bogo_audience ON public.bogo_offers(audience);

ALTER TABLE public.bogo_offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read bogo_offers" ON public.bogo_offers;
CREATE POLICY "Allow read bogo_offers" ON public.bogo_offers
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow write bogo_offers" ON public.bogo_offers;
CREATE POLICY "Allow write bogo_offers" ON public.bogo_offers
    FOR ALL USING (true) WITH CHECK (true);

NOTIFY pgrst, 'reload schema';

COMMIT;
