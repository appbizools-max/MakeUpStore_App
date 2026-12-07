-- ============================================================================
-- 02_tables.sql
-- Consolidated Production Schema (33 Tables)
-- Pure PostgreSQL 14+ / 17+ syntax (No auth.* or storage.* dependencies)
-- ============================================================================

-- 1. USERS (Retail & B2B Customers)
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  name TEXT,
  email TEXT,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'general',
  requested_role TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_b2b BOOLEAN NOT NULL DEFAULT FALSE,
  b2b_status TEXT NOT NULL DEFAULT 'none',
  b2b_verified_at TIMESTAMPTZ,
  b2b_expiry_date TIMESTAMPTZ,
  business_name TEXT,
  gst_number TEXT,
  salon_name TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  pincode TEXT,
  fcm_token TEXT,
  profile_completed BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. CATEGORIES
CREATE TABLE IF NOT EXISTS public.categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT,
  description TEXT,
  image TEXT,
  icon TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  show_in_home BOOLEAN NOT NULL DEFAULT TRUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. SUBCATEGORIES (Referenced by admin & mobile; previously missing from 001-029)
CREATE TABLE IF NOT EXISTS public.subcategories (
  id TEXT PRIMARY KEY,
  category_id TEXT,
  category_name TEXT,
  name TEXT NOT NULL,
  slug TEXT,
  description TEXT,
  image TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. BRANDS
CREATE TABLE IF NOT EXISTS public.brands (
  id TEXT PRIMARY KEY,
  brand_number TEXT,
  name TEXT NOT NULL,
  slug TEXT,
  category TEXT,
  description TEXT,
  logo TEXT,
  banner_image TEXT,
  origin_country TEXT,
  website_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. PRODUCTS
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT,
  brand_id TEXT,
  brand_name TEXT,
  category_id TEXT,
  category TEXT,
  subcategory_id TEXT,
  subcategory TEXT,
  sub_category TEXT,
  variant_type TEXT,
  product_type TEXT,
  product_family TEXT,
  description TEXT,
  how_to_use TEXT,
  barcode TEXT,
  sku TEXT,
  mrp NUMERIC(12, 2) NOT NULL DEFAULT 0,
  general_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  general_discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  salon_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  salon_discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  makeup_artist_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  makeup_artist_discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  beautician_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  beautician_discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  gst_percentage NUMERIC(5, 2) NOT NULL DEFAULT 18,
  size_value TEXT,
  size_unit TEXT,
  custom_size_unit TEXT,
  image TEXT,
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  shades JSONB NOT NULL DEFAULT '[]'::jsonb,
  quantity_tiers JSONB NOT NULL DEFAULT '[]'::jsonb,
  purchase_options JSONB NOT NULL DEFAULT '[]'::jsonb,
  additional_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  specifications JSONB NOT NULL DEFAULT '{}'::jsonb,
  key_points JSONB NOT NULL DEFAULT '[]'::jsonb,
  benefits JSONB NOT NULL DEFAULT '[]'::jsonb,
  highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
  ingredients TEXT,
  search_keywords TEXT,
  search_aliases JSONB NOT NULL DEFAULT '[]'::jsonb,
  channel_visibility TEXT NOT NULL DEFAULT 'both',
  b2b_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  b2c_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'published',
  rating NUMERIC(3, 2) NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  is_trending BOOLEAN NOT NULL DEFAULT FALSE,
  trending_priority INTEGER NOT NULL DEFAULT 0,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  featured_priority INTEGER NOT NULL DEFAULT 0,
  is_bestseller BOOLEAN NOT NULL DEFAULT FALSE,
  bestseller_priority INTEGER NOT NULL DEFAULT 0,
  is_recent BOOLEAN NOT NULL DEFAULT FALSE,
  recent_priority INTEGER NOT NULL DEFAULT 0,
  is_top_recommendation BOOLEAN NOT NULL DEFAULT FALSE,
  recommendation_priority INTEGER NOT NULL DEFAULT 0,
  show_in_new_arrivals BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  display_order INTEGER NOT NULL DEFAULT 0,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. BRANCHES
CREATE TABLE IF NOT EXISTS public.branches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  pincode TEXT,
  phone TEXT,
  email TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  operating_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. CUSTOMER ADDRESSES (and addresses alias)
CREATE TABLE IF NOT EXISTS public.addresses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  label TEXT DEFAULT 'Home',
  recipient_name TEXT,
  phone TEXT,
  address_line1 TEXT,
  address_line2 TEXT,
  landmark TEXT,
  city TEXT,
  state TEXT,
  pincode TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. ORDERS
CREATE TABLE IF NOT EXISTS public.orders (
  id TEXT PRIMARY KEY,
  order_number TEXT,
  user_id TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  customer_email TEXT,
  user_role TEXT NOT NULL DEFAULT 'general',
  branch_id TEXT,
  shipping_address JSONB NOT NULL DEFAULT '{}'::jsonb,
  delivery_latitude DOUBLE PRECISION,
  delivery_longitude DOUBLE PRECISION,
  delivery_distance_km NUMERIC(8, 2),
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  delivery_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cod',
  payment_status TEXT NOT NULL DEFAULT 'pending',
  status TEXT NOT NULL DEFAULT 'pending',
  internal_status TEXT DEFAULT 'pending',
  fulfillment_status TEXT DEFAULT 'unfulfilled',
  delivery_partner_id TEXT,
  delivery_partner_name TEXT,
  expected_delivery_date TIMESTAMPTZ,
  delay_reason TEXT,
  delay_note TEXT,
  rejection_reason TEXT,
  cancellation_reason TEXT,
  cancelled_at TIMESTAMPTZ,
  status_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. ORDER STATUS HISTORY
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL,
  status TEXT NOT NULL,
  title TEXT,
  customer_message TEXT,
  changed_by TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. ORDER ITEMS HISTORY (Reports & Historical Pricing Snapshot)
CREATE TABLE IF NOT EXISTS public.order_items_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL,
  product_id TEXT,
  product_name TEXT,
  brand_name TEXT,
  category_name TEXT,
  shade_name TEXT,
  sku TEXT,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  mrp NUMERIC(12, 2) NOT NULL DEFAULT 0,
  line_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. ORDER FULFILLMENT ACTIVITIES
CREATE TABLE IF NOT EXISTS public.order_fulfillment_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL,
  employee_id TEXT,
  employee_name TEXT,
  action_type TEXT NOT NULL,
  notes TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. ORDER DELIVERY HISTORY
CREATE TABLE IF NOT EXISTS public.order_delivery_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL,
  delivery_type TEXT NOT NULL,
  delivered_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  remaining_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  delay_reason TEXT,
  delay_note TEXT,
  expected_date TIMESTAMPTZ,
  delivered_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. UPI PAYMENT VERIFICATIONS
CREATE TABLE IF NOT EXISTS public.upi_payment_verifications (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  user_id TEXT,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  upi_ref_id TEXT,
  screenshot_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  submission_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. FAVORITES / WISHLIST
CREATE TABLE IF NOT EXISTS public.favorites (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. ABANDONED CARTS
CREATE TABLE IF NOT EXISTS public.abandoned_carts (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  cart_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'abandoned',
  recovery_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. B2B VERIFICATIONS
CREATE TABLE IF NOT EXISTS public.b2b_verifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  applicant_name TEXT,
  phone TEXT,
  email TEXT,
  requested_role TEXT NOT NULL,
  business_name TEXT,
  gst_number TEXT,
  license_number TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  pincode TEXT,
  specializations JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  expiry_date TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. VERIFICATION DOCUMENTS
CREATE TABLE IF NOT EXISTS public.verification_documents (
  id TEXT PRIMARY KEY,
  verification_id TEXT NOT NULL,
  user_id TEXT,
  document_type TEXT NOT NULL,
  file_name TEXT,
  file_url TEXT NOT NULL,
  mime_type TEXT,
  file_size_bytes BIGINT DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'uploaded',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. VERIFICATION HISTORY
CREATE TABLE IF NOT EXISTS public.verification_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_id TEXT NOT NULL,
  user_id TEXT,
  action TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  performed_by TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. EMPLOYEES
CREATE TABLE IF NOT EXISTS public.employees (
  id TEXT PRIMARY KEY,
  employee_code TEXT UNIQUE,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'staff',
  department TEXT,
  branch_id TEXT,
  password_hash TEXT,
  invitation_token TEXT,
  invitation_status TEXT DEFAULT 'active',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'active',
  avatar_url TEXT,
  vehicle_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. EMPLOYEE PERMISSIONS
CREATE TABLE IF NOT EXISTS public.employee_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21. EMPLOYEE ACTIVITY LOGS
CREATE TABLE IF NOT EXISTS public.employee_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id TEXT,
  employee_name TEXT,
  action TEXT NOT NULL,
  module TEXT,
  entity_type TEXT,
  entity_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT DEFAULT 'success',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 22. EMPLOYEE STAGED OPERATIONS & EMPLOYEE OPERATIONS (Approval Center)
CREATE TABLE IF NOT EXISTS public.employee_staged_operations (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  employee_name TEXT,
  operation_type TEXT NOT NULL,
  module TEXT NOT NULL,
  entity_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.employee_operations (
  id TEXT PRIMARY KEY,
  employee_id TEXT,
  employee_name TEXT,
  operation_type TEXT NOT NULL,
  module TEXT,
  entity_type TEXT,
  entity_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 23. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  target_role TEXT DEFAULT 'customer',
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  order_id TEXT,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 24. CUSTOMER SEARCH REQUESTS
CREATE TABLE IF NOT EXISTS public.customer_search_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  query TEXT NOT NULL,
  results_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 25. CUSTOMER FOLLOWUPS & FOLLOWUP HISTORY
CREATE TABLE IF NOT EXISTS public.customer_followups (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  product_id TEXT,
  product_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  next_followup_date TIMESTAMPTZ,
  assigned_to TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.customer_followup_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  followup_id TEXT NOT NULL,
  action TEXT NOT NULL,
  notes TEXT,
  performed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 26. HOME BANNERS & BOGO OFFERS
CREATE TABLE IF NOT EXISTS public.home_banners (
  id TEXT PRIMARY KEY,
  title TEXT,
  subtitle TEXT,
  image_url TEXT NOT NULL,
  layer TEXT NOT NULL DEFAULT 'hero',
  target_audience TEXT NOT NULL DEFAULT 'both',
  click_target_type TEXT DEFAULT 'none',
  click_target_value TEXT,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'active',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bogo_offers (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  buy_quantity INTEGER NOT NULL DEFAULT 1,
  get_quantity INTEGER NOT NULL DEFAULT 1,
  applicable_product_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  applicable_category_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  target_audience TEXT NOT NULL DEFAULT 'both',
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 27. PRICING RULES & STORE SETTINGS & SEO SETTINGS
CREATE TABLE IF NOT EXISTS public.pricing_rules (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  discount_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0,
  min_order_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.store_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

-- 28. BULK DRAFT SESSIONS, CHUNKS, IMPORT JOBS & EXCEL HISTORY
CREATE TABLE IF NOT EXISTS public.bulk_product_drafts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand_name TEXT,
  total_rows INTEGER NOT NULL DEFAULT 0,
  valid_rows INTEGER NOT NULL DEFAULT 0,
  incomplete_rows INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bulk_product_draft_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL DEFAULT 0,
  rows_data JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bulk_import_jobs (
  id TEXT PRIMARY KEY,
  draft_id TEXT,
  total_items INTEGER NOT NULL DEFAULT 0,
  processed_items INTEGER NOT NULL DEFAULT 0,
  failed_items INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  error_log JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.excel_upload_history (
  id TEXT PRIMARY KEY,
  file_name TEXT NOT NULL,
  brand_name TEXT,
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  storage_bucket TEXT DEFAULT 'excel-uploads',
  storage_path TEXT,
  file_url TEXT,
  file_base64 TEXT,
  total_products INTEGER NOT NULL DEFAULT 0,
  imported_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  upload_status TEXT NOT NULL DEFAULT 'completed',
  uploaded_by_id TEXT,
  uploaded_by_name TEXT,
  import_details JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 29. ADMIN SECURITY & CONTACT INQUIRIES & EXPENSES
CREATE TABLE IF NOT EXISTS public.admin_security_profiles (
  id TEXT PRIMARY KEY,
  admin_email TEXT NOT NULL,
  totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  totp_secret TEXT,
  backup_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admin_2fa_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  success BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.contact_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  message TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'salbeau_landing_page',
  status TEXT NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'operational',
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  branch_id TEXT,
  notes TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
