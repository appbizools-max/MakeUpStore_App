-- ============================================================================
-- 031_recycle_bin_soft_delete.sql
-- Enterprise Centralized Recycle Bin, Soft Delete & 30-Day Retention Policy
-- ============================================================================

-- 1. Centralized Recycle Bin / Deletion Audit Table
CREATE TABLE IF NOT EXISTS public.recycle_bin (
  id TEXT PRIMARY KEY,
  module_name TEXT NOT NULL,
  source_table TEXT NOT NULL,
  deleted_record_id TEXT NOT NULL,
  deleted_data_name TEXT NOT NULL,
  record_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  related_snapshots JSONB NOT NULL DEFAULT '[]'::jsonb,
  deleted_by TEXT NOT NULL,
  deleted_by_name TEXT NOT NULL,
  deleted_by_role TEXT NOT NULL CHECK (deleted_by_role IN ('admin', 'employee')),
  deletion_reason TEXT DEFAULT '',
  deletion_status TEXT NOT NULL DEFAULT 'deleted' CHECK (deletion_status IN ('deleted', 'restored', 'permanently_deleted')),
  is_deleted BOOLEAN NOT NULL DEFAULT TRUE,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  scheduled_permanent_deletion_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  restored_at TIMESTAMPTZ,
  restored_by TEXT,
  restored_by_name TEXT,
  permanently_deleted_at TIMESTAMPTZ,
  permanently_deleted_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recycle_bin_status_deleted_at
  ON public.recycle_bin (deletion_status, deleted_at DESC);
CREATE INDEX IF NOT EXISTS idx_recycle_bin_module
  ON public.recycle_bin (module_name);
CREATE INDEX IF NOT EXISTS idx_recycle_bin_deleted_by_role
  ON public.recycle_bin (deleted_by_role, deleted_by_name);
CREATE INDEX IF NOT EXISTS idx_recycle_bin_scheduled_purge
  ON public.recycle_bin (scheduled_permanent_deletion_at ASC)
  WHERE deletion_status = 'deleted';

-- 2. Add soft-delete columns to all core entity tables (idempotent)
DO $$
DECLARE
  tbl TEXT;
  tables_to_alter TEXT[] := ARRAY[
    'users',
    'employees',
    'products',
    'orders',
    'categories',
    'subcategories',
    'brands',
    'branches',
    'home_banners',
    'bogo_offers',
    'b2b_verifications',
    'abandoned_carts',
    'customer_search_requests',
    'verification_documents',
    'store_settings',
    'employee_permissions',
    'product_types'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables_to_alter LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS deleted_by TEXT', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS deleted_by_role TEXT', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS deletion_reason TEXT', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS scheduled_permanent_deletion_at TIMESTAMPTZ', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS restored_at TIMESTAMPTZ', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS restored_by TEXT', tbl);
      EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%s_is_deleted ON public.%I (is_deleted)', tbl, tbl);
    END IF;
  END LOOP;
END $$;

-- 3. Transactional Soft Delete RPC
CREATE OR REPLACE FUNCTION public.soft_delete_record(
  p_recycle_id TEXT,
  p_module_name TEXT,
  p_source_table TEXT,
  p_record_id TEXT,
  p_data_name TEXT,
  p_record_snapshot JSONB,
  p_related_snapshots JSONB DEFAULT '[]'::jsonb,
  p_deleted_by TEXT DEFAULT 'admin',
  p_deleted_by_name TEXT DEFAULT 'Administrator',
  p_deleted_by_role TEXT DEFAULT 'admin',
  p_deletion_reason TEXT DEFAULT ''
)
RETURNS public.recycle_bin
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_purge_at TIMESTAMPTZ := NOW() + INTERVAL '30 days';
  v_role TEXT := CASE WHEN LOWER(COALESCE(p_deleted_by_role, 'admin')) = 'employee' THEN 'employee' ELSE 'admin' END;
  v_entry public.recycle_bin;
BEGIN
  IF to_regclass('public.' || p_source_table) IS NOT NULL THEN
    EXECUTE format(
      'UPDATE public.%I SET is_deleted = TRUE, deleted_at = $1, deleted_by = $2, deleted_by_role = $3, deletion_reason = $4, scheduled_permanent_deletion_at = $5 WHERE id::text = $6',
      p_source_table
    ) USING v_now, p_deleted_by, v_role, COALESCE(p_deletion_reason, ''), v_purge_at, p_record_id;
  END IF;

  INSERT INTO public.recycle_bin (
    id, module_name, source_table, deleted_record_id, deleted_data_name,
    record_snapshot, related_snapshots,
    deleted_by, deleted_by_name, deleted_by_role, deletion_reason,
    deletion_status, is_deleted, deleted_at, scheduled_permanent_deletion_at,
    created_at, updated_at
  ) VALUES (
    p_recycle_id, p_module_name, p_source_table, p_record_id, COALESCE(NULLIF(p_data_name, ''), p_record_id),
    COALESCE(p_record_snapshot, '{}'::jsonb), COALESCE(p_related_snapshots, '[]'::jsonb),
    COALESCE(p_deleted_by, 'admin'), COALESCE(p_deleted_by_name, 'Administrator'), v_role, COALESCE(p_deletion_reason, ''),
    'deleted', TRUE, v_now, v_purge_at, v_now, v_now
  )
  RETURNING * INTO v_entry;

  RETURN v_entry;
END;
$$;

-- 4. Transactional Admin-Only Restore RPC (never creates duplicate records)
CREATE OR REPLACE FUNCTION public.restore_recycle_bin_record(
  p_recycle_id TEXT,
  p_restored_by TEXT DEFAULT 'admin',
  p_restored_by_name TEXT DEFAULT 'Administrator',
  p_restored_by_role TEXT DEFAULT 'admin'
)
RETURNS public.recycle_bin
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_entry public.recycle_bin;
BEGIN
  IF LOWER(COALESCE(p_restored_by_role, '')) <> 'admin' THEN
    RAISE EXCEPTION 'Access denied: Only administrators can restore deleted records';
  END IF;

  SELECT * INTO v_entry FROM public.recycle_bin WHERE id = p_recycle_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recycle bin record not found: %', p_recycle_id;
  END IF;

  IF v_entry.deletion_status <> 'deleted' THEN
    RAISE EXCEPTION 'Record is already %', v_entry.deletion_status;
  END IF;

  IF to_regclass('public.' || v_entry.source_table) IS NOT NULL THEN
    EXECUTE format(
      'UPDATE public.%I SET is_deleted = FALSE, restored_at = $1, restored_by = $2 WHERE id::text = $3',
      v_entry.source_table
    ) USING v_now, p_restored_by, v_entry.deleted_record_id;
  END IF;

  UPDATE public.recycle_bin
  SET
    deletion_status = 'restored',
    is_deleted = FALSE,
    restored_at = v_now,
    restored_by = p_restored_by,
    restored_by_name = p_restored_by_name,
    updated_at = v_now
  WHERE id = p_recycle_id
  RETURNING * INTO v_entry;

  RETURN v_entry;
END;
$$;

-- 5. Transactional Admin-Only Permanent Delete RPC (strictly denies employees)
CREATE OR REPLACE FUNCTION public.permanently_delete_recycle_bin_record(
  p_recycle_id TEXT,
  p_actor_id TEXT DEFAULT 'admin',
  p_actor_role TEXT DEFAULT 'admin'
)
RETURNS public.recycle_bin
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_entry public.recycle_bin;
BEGIN
  IF LOWER(COALESCE(p_actor_role, '')) <> 'admin' THEN
    RAISE EXCEPTION 'Access denied: Employees cannot permanently delete records';
  END IF;

  SELECT * INTO v_entry FROM public.recycle_bin WHERE id = p_recycle_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recycle bin record not found: %', p_recycle_id;
  END IF;

  IF v_entry.deletion_status = 'restored' THEN
    RAISE EXCEPTION 'Cannot permanently delete a restored record';
  END IF;

  IF to_regclass('public.' || v_entry.source_table) IS NOT NULL THEN
    EXECUTE format('DELETE FROM public.%I WHERE id::text = $1', v_entry.source_table)
    USING v_entry.deleted_record_id;
  END IF;

  UPDATE public.recycle_bin
  SET
    deletion_status = 'permanently_deleted',
    is_deleted = TRUE,
    permanently_deleted_at = v_now,
    permanently_deleted_by = p_actor_id,
    updated_at = v_now
  WHERE id = p_recycle_id
  RETURNING * INTO v_entry;

  RETURN v_entry;
END;
$$;

-- 6. Automated 30-Day Retention Cleanup Job Function (never touches restored records)
CREATE OR REPLACE FUNCTION public.cleanup_expired_recycle_bin_records()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_row RECORD;
  v_count INTEGER := 0;
BEGIN
  FOR v_row IN
    SELECT * FROM public.recycle_bin
    WHERE deletion_status = 'deleted'
      AND scheduled_permanent_deletion_at <= NOW()
    FOR UPDATE SKIP LOCKED
  LOOP
    IF to_regclass('public.' || v_row.source_table) IS NOT NULL THEN
      EXECUTE format('DELETE FROM public.%I WHERE id::text = $1 AND COALESCE(is_deleted, TRUE) = TRUE', v_row.source_table)
      USING v_row.deleted_record_id;
    END IF;

    UPDATE public.recycle_bin
    SET
      deletion_status = 'permanently_deleted',
      permanently_deleted_at = NOW(),
      permanently_deleted_by = 'system_retention_30d',
      updated_at = NOW()
    WHERE id = v_row.id;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- Schedule daily background cleanup if pg_cron extension is available
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'salbeau_recycle_bin_30d_cleanup',
      '0 2 * * *',
      'SELECT public.cleanup_expired_recycle_bin_records();'
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 7. Row Level Security for recycle_bin
ALTER TABLE public.recycle_bin ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read recycle_bin" ON public.recycle_bin;
CREATE POLICY "Allow authenticated read recycle_bin"
  ON public.recycle_bin FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow insert recycle_bin" ON public.recycle_bin;
CREATE POLICY "Allow insert recycle_bin"
  ON public.recycle_bin FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update recycle_bin" ON public.recycle_bin;
CREATE POLICY "Allow update recycle_bin"
  ON public.recycle_bin FOR UPDATE USING (true);
