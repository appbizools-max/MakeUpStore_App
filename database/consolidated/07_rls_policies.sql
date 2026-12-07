-- ============================================================================
-- 07_rls_policies.sql
-- Standard Row Level Security Policies (Local PostgreSQL & Supabase Compatible)
-- Note: Supabase-specific auth.uid() / storage.* policies are in 10_supabase_platform.sql
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
  all_tables TEXT[] := ARRAY[
    'users', 'categories', 'subcategories', 'brands', 'products',
    'branches', 'addresses', 'orders', 'order_status_history',
    'order_items_history', 'order_fulfillment_activities', 'order_delivery_history',
    'upi_payment_verifications', 'favorites', 'abandoned_carts',
    'b2b_verifications', 'verification_documents', 'verification_history',
    'employee_staged_operations', 'employee_operations', 'employees', 'employee_permissions', 'employee_activity_logs', 'notifications', 'customer_search_requests',
    'customer_followups', 'customer_followup_history', 'home_banners',
    'bogo_offers', 'pricing_rules', 'store_settings', 'seo_settings',
    'bulk_product_drafts', 'bulk_product_draft_chunks', 'bulk_import_jobs',
    'excel_upload_history', 'admin_security_profiles', 'admin_2fa_audit_logs',
    'contact_inquiries', 'expenses'
  ];
BEGIN
  FOREACH tbl IN ARRAY all_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Allow application access on %s" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "Allow application access on %s" ON public.%I FOR ALL USING (true) WITH CHECK (true);',
      tbl,
      tbl
    );
  END LOOP;
END $$;
