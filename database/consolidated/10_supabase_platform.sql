-- ============================================================================
-- 10_supabase_platform.sql
-- SUPABASE-ONLY PLATFORM CONFIGURATION (DO NOT RUN ON LOCAL POSTGRESQL)
-- Configures Supabase Storage buckets, Storage RLS policies, and Realtime.
-- ============================================================================

-- 1. Storage Buckets
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('brand-logos', 'brand-logos', true),
  ('product-images', 'product-images', true),
  ('b2b-documents', 'b2b-documents', false),
  ('excel-uploads', 'excel-uploads', true)
ON CONFLICT (id) DO NOTHING;

-- 2. Storage Object Policies
DROP POLICY IF EXISTS "Public read brand-logos" ON storage.objects;
CREATE POLICY "Public read brand-logos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'brand-logos');

DROP POLICY IF EXISTS "Public read product-images" ON storage.objects;
CREATE POLICY "Public read product-images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Public read excel-uploads" ON storage.objects;
CREATE POLICY "Public read excel-uploads"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'excel-uploads');

DROP POLICY IF EXISTS "Authenticated upload public buckets" ON storage.objects;
CREATE POLICY "Authenticated upload public buckets"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id IN ('brand-logos', 'product-images', 'excel-uploads', 'b2b-documents'));

-- 3. Supabase Realtime Publication (Safe idempotent registration)
DO $$
DECLARE
  tbl TEXT;
  rt_tables TEXT[] := ARRAY['orders', 'notifications', 'users', 'b2b_verifications', 'seo_settings', 'home_banners'];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY rt_tables LOOP
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
      EXCEPTION WHEN duplicate_object THEN
        NULL;
      END;
    END LOOP;
  END IF;
END $$;
