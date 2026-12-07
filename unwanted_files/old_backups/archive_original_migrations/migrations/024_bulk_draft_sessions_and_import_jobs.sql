-- ==============================================================================
-- SALBEAU BULK PRODUCT WORKSPACE: MULTI-DRAFT SESSIONS & 10K IMPORT JOB TRACKING
-- Migration: 024_bulk_draft_sessions_and_import_jobs.sql
-- ==============================================================================

BEGIN;

-- 1. Bulk Product Draft Sessions (Metadata)
CREATE TABLE IF NOT EXISTS public.bulk_product_drafts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT 'Untitled Bulk Draft',
    source TEXT DEFAULT 'direct', -- 'direct' | 'excel' | 'paste'
    file_name TEXT,
    row_count INTEGER NOT NULL DEFAULT 0,
    incomplete_count INTEGER NOT NULL DEFAULT 0,
    ready_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft', -- 'draft' | 'incomplete' | 'ready' | 'processing' | 'imported' | 'failed'
    sync_status TEXT DEFAULT 'synced',
    created_by TEXT DEFAULT 'Admin',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bpd_updated_at ON public.bulk_product_drafts(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_bpd_status ON public.bulk_product_drafts(status);

ALTER TABLE public.bulk_product_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all bulk_product_drafts" ON public.bulk_product_drafts;
CREATE POLICY "Allow all bulk_product_drafts" ON public.bulk_product_drafts
    FOR ALL USING (true) WITH CHECK (true);

-- 2. Chunked Draft Rows Storage (Supports 10,000+ rows without payload size limits)
CREATE TABLE IF NOT EXISTS public.bulk_product_draft_chunks (
    id TEXT PRIMARY KEY,
    draft_id TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    rows_data JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bpdc_draft_id ON public.bulk_product_draft_chunks(draft_id, chunk_index);

ALTER TABLE public.bulk_product_draft_chunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all bulk_product_draft_chunks" ON public.bulk_product_draft_chunks;
CREATE POLICY "Allow all bulk_product_draft_chunks" ON public.bulk_product_draft_chunks
    FOR ALL USING (true) WITH CHECK (true);

-- 3. Bulk Import Job Progress Tracking (Recoverable 10k batch imports)
CREATE TABLE IF NOT EXISTS public.bulk_import_jobs (
    id TEXT PRIMARY KEY,
    draft_id TEXT,
    total_products INTEGER NOT NULL DEFAULT 0,
    processing_count INTEGER NOT NULL DEFAULT 0,
    completed_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    pending_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'running', -- 'running' | 'completed' | 'partial_failure' | 'failed'
    error_summary JSONB DEFAULT '[]'::jsonb,
    created_by TEXT DEFAULT 'Admin',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bij_draft_id ON public.bulk_import_jobs(draft_id);

ALTER TABLE public.bulk_import_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all bulk_import_jobs" ON public.bulk_import_jobs;
CREATE POLICY "Allow all bulk_import_jobs" ON public.bulk_import_jobs
    FOR ALL USING (true) WITH CHECK (true);

NOTIFY pgrst, 'reload schema';

COMMIT;
