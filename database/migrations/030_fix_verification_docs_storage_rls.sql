-- ============================================================================
-- Migration 030: Allow B2B verification document uploads & reads in verification-docs
-- Fixes: "new row violates row-level security policy" during mobile B2B upload
-- Safe to run multiple times (idempotent).
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'verification-docs',
  'verification-docs',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Users can upload own verification docs" ON storage.objects;
DROP POLICY IF EXISTS "Users can view own verification docs" ON storage.objects;
DROP POLICY IF EXISTS "Allow B2B verification doc uploads" ON storage.objects;
DROP POLICY IF EXISTS "Allow B2B verification doc reads" ON storage.objects;

CREATE POLICY "Allow B2B verification doc uploads"
ON storage.objects
FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'verification-docs');

CREATE POLICY "Allow B2B verification doc reads"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (bucket_id = 'verification-docs');
