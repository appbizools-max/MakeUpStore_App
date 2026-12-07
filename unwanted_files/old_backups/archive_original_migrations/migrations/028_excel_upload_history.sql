-- ============================================================================
-- MIGRATION 028: Original Excel File Storage & Excel Upload History
-- Stores exact original uploaded Excel files in Supabase Storage + metadata
-- and row-level import/error history in public.excel_upload_history.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.excel_upload_history (
  id TEXT PRIMARY KEY,
  file_name TEXT NOT NULL,
  brand_name TEXT,
  file_size_bytes BIGINT DEFAULT 0,
  storage_bucket TEXT DEFAULT 'excel-uploads',
  storage_path TEXT,
  file_url TEXT,
  file_base64 TEXT,
  total_products INTEGER DEFAULT 0,
  imported_count INTEGER DEFAULT 0,
  failed_count INTEGER DEFAULT 0,
  duplicate_count INTEGER DEFAULT 0,
  upload_status TEXT DEFAULT 'completed',
  uploaded_by_id TEXT,
  uploaded_by_name TEXT,
  import_details JSONB DEFAULT '[]'::jsonb,
  error_rows JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_excel_upload_history_created_at
  ON public.excel_upload_history (created_at DESC);

ALTER TABLE public.excel_upload_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow full access to excel_upload_history" ON public.excel_upload_history;
CREATE POLICY "Allow full access to excel_upload_history"
  ON public.excel_upload_history
  FOR ALL USING (true) WITH CHECK (true);

-- Storage bucket for original uploaded Excel workbooks
INSERT INTO storage.buckets (id, name, public)
VALUES ('excel-uploads', 'excel-uploads', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read excel-uploads" ON storage.objects;
CREATE POLICY "Public read excel-uploads"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'excel-uploads');

DROP POLICY IF EXISTS "Authenticated upload excel-uploads" ON storage.objects;
CREATE POLICY "Authenticated upload excel-uploads"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'excel-uploads');
