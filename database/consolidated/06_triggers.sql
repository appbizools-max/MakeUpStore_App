-- ============================================================================
-- 06_triggers.sql
-- Consolidated PostgreSQL Triggers (Idempotent)
-- ============================================================================

-- Auto-assign brand_number on brands insert
DROP TRIGGER IF EXISTS trg_brands_assign_number ON public.brands;
CREATE TRIGGER trg_brands_assign_number
  BEFORE INSERT ON public.brands
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_assign_brand_number();

-- Auto-update updated_at timestamps across core mutable tables
DO $$
DECLARE
  tbl TEXT;
  target_tables TEXT[] := ARRAY[
    'users',
    'categories',
    'subcategories',
    'brands',
    'products',
    'branches',
    'addresses',
    'orders',
    'upi_payment_verifications',
    'abandoned_carts',
    'b2b_verifications',
    'verification_documents',
    'employees',
    'employee_permissions',
    'employee_staged_operations',
    'employee_operations',
    'customer_search_requests',
    'customer_followups',
    'home_banners',
    'bogo_offers',
    'pricing_rules',
    'store_settings',
    'seo_settings',
    'bulk_product_drafts',
    'bulk_import_jobs',
    'admin_security_profiles',
    'expenses'
  ];
BEGIN
  FOREACH tbl IN ARRAY target_tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();',
      tbl,
      tbl
    );
  END LOOP;
END $$;
