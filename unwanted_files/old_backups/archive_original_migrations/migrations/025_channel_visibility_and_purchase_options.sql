-- ==============================================================================
-- SALBEAU CENTRALIZED PRODUCT MASTER: CHANNEL VISIBILITY & PURCHASE OPTIONS
-- Migration: 025_channel_visibility_and_purchase_options.sql
-- ==============================================================================

BEGIN;

ALTER TABLE public.products
ADD COLUMN IF NOT EXISTS channel_visibility TEXT NOT NULL DEFAULT 'both' CHECK (channel_visibility IN ('both', 'b2b', 'b2c')),
ADD COLUMN IF NOT EXISTS b2b_enabled BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS b2c_enabled BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS purchase_options JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_products_channel_visibility ON public.products(channel_visibility);
CREATE INDEX IF NOT EXISTS idx_products_b2b_enabled ON public.products(b2b_enabled);
CREATE INDEX IF NOT EXISTS idx_products_b2c_enabled ON public.products(b2c_enabled);

NOTIFY pgrst, 'reload schema';

COMMIT;
