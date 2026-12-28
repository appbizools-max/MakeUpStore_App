-- Salbeau MakeUpStore — Normalized PostgreSQL Schema (Next.js + PostgreSQL 17)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users (B2C & B2B Customers)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY DEFAULT ('u_' || replace(gen_random_uuid()::text, '-', '')),
  user_code TEXT UNIQUE,
  phone TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  email TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'general' CHECK (role IN ('general', 'salon', 'artist', 'beautician')),
  business_name TEXT DEFAULT '',
  gst_no TEXT DEFAULT '',
  city TEXT DEFAULT '',
  state TEXT DEFAULT '',
  pincode TEXT DEFAULT '',
  address TEXT DEFAULT '',
  b2b_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified', 'pending', 'approved', 'rejected', 'suspended')),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE SEQUENCE IF NOT EXISTS seq_user_code_b2c START 1;
CREATE SEQUENCE IF NOT EXISTS seq_user_code_b2b START 1;

CREATE OR REPLACE FUNCTION public.generate_user_code(p_role text, p_created_at timestamp with time zone DEFAULT now())
 RETURNS text
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_prefix TEXT;
  v_year TEXT;
  v_seq BIGINT;
BEGIN
  IF lower(COALESCE(p_role, 'general')) IN ('salon', 'artist', 'beautician', 'b2b') THEN
    v_prefix := 'B2B';
    v_seq := nextval('seq_user_code_b2b');
  ELSE
    v_prefix := 'B2C';
    v_seq := nextval('seq_user_code_b2c');
  END IF;
  v_year := to_char(COALESCE(p_created_at, NOW()) AT TIME ZONE 'Asia/Kolkata', 'YY');
  RETURN v_prefix || '-' || v_year || '-' || lpad(v_seq::text, 6, '0');
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_fn_assign_user_code()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.user_code IS NULL OR btrim(NEW.user_code) = '' THEN
      NEW.user_code := generate_user_code(NEW.role, NEW.created_at);
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.user_code IS NOT NULL AND btrim(OLD.user_code) <> '' THEN
      NEW.user_code := OLD.user_code;
    ELSIF NEW.user_code IS NULL OR btrim(NEW.user_code) = '' THEN
      NEW.user_code := generate_user_code(NEW.role, COALESCE(NEW.created_at, OLD.created_at));
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_assign_user_code ON users;
CREATE TRIGGER trg_assign_user_code
BEFORE INSERT OR UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION trg_fn_assign_user_code();

-- 2. Staff & Admin Accounts (RBAC)
CREATE TABLE IF NOT EXISTS employees (
  id TEXT PRIMARY KEY DEFAULT ('emp_' || replace(gen_random_uuid()::text, '-', '')),
  employee_code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT DEFAULT '',
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operations' CHECK (role IN ('admin', 'superadmin', 'operations', 'catalog_manager', 'order_manager', 'finance', 'delivery_partner')),
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Categories & Subcategories
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY DEFAULT ('cat_' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  image TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subcategories (
  id TEXT PRIMARY KEY DEFAULT ('sub_' || replace(gen_random_uuid()::text, '-', '')),
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  image TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (category_id, slug)
);

-- 4. Brands
CREATE TABLE IF NOT EXISTS brands (
  id TEXT PRIMARY KEY DEFAULT ('brd_' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  logo TEXT DEFAULT '',
  category TEXT DEFAULT '',
  categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  subcategories JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_top_brand BOOLEAN NOT NULL DEFAULT FALSE,
  top_brand_order INTEGER NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Products & Relational Shades/Variants
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY DEFAULT ('prd_' || replace(gen_random_uuid()::text, '-', '')),
  sku TEXT UNIQUE NOT NULL,
  barcode TEXT DEFAULT '',
  name TEXT NOT NULL,
  brand_id TEXT REFERENCES brands(id) ON DELETE SET NULL,
  brand_name TEXT NOT NULL DEFAULT '',
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  category_name TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  subcategory_name TEXT DEFAULT '',
  subcategory TEXT DEFAULT '',
  description TEXT DEFAULT '',
  how_to_use TEXT DEFAULT '',
  mrp NUMERIC(12,2) NOT NULL CHECK (mrp >= 0),
  general_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  salon_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  artist_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  beautician_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0,
  image TEXT DEFAULT '',
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  shades JSONB NOT NULL DEFAULT '[]'::jsonb,
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  specifications JSONB NOT NULL DEFAULT '{}'::jsonb,
  additional_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
  quantity_tiers JSONB NOT NULL DEFAULT '{}'::jsonb,
  variant_type TEXT DEFAULT 'Standard',
  product_type TEXT DEFAULT 'Standard',
  product_family TEXT DEFAULT '',
  channel_visibility TEXT NOT NULL DEFAULT 'both' CHECK (channel_visibility IN ('both', 'b2c', 'b2b')),
  b2b_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_trending BOOLEAN NOT NULL DEFAULT FALSE,
  is_bestseller BOOLEAN NOT NULL DEFAULT FALSE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  approval_status TEXT NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_shades (
  id TEXT PRIMARY KEY DEFAULT ('shd_' || replace(gen_random_uuid()::text, '-', '')),
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  brand_id TEXT REFERENCES brands(id) ON DELETE SET NULL,
  shade_name TEXT NOT NULL,
  sku TEXT NOT NULL,
  hex_color TEXT DEFAULT '#D81B60',
  image TEXT DEFAULT '',
  mrp_override NUMERIC(12,2),
  stock INTEGER NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, shade_name)
);

-- 6. Dedicated App Settings & Pricing Rules (no overloading brands table!)
CREATE TABLE IF NOT EXISTS app_configs (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Banners
CREATE TABLE IF NOT EXISTS banners (
  id TEXT PRIMARY KEY DEFAULT ('ban_' || replace(gen_random_uuid()::text, '-', '')),
  title TEXT NOT NULL,
  layer TEXT NOT NULL DEFAULT 'hero' CHECK (layer IN ('hero', 'promo', 'category', 'small_promo', 'featured')),
  category_name TEXT DEFAULT '',
  image_url TEXT NOT NULL,
  target_audience TEXT NOT NULL DEFAULT 'all' CHECK (target_audience IN ('all', 'b2c', 'b2b')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. B2B Verifications
CREATE TABLE IF NOT EXISTS b2b_verifications (
  id TEXT PRIMARY KEY DEFAULT ('b2b_' || replace(gen_random_uuid()::text, '-', '')),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('salon', 'artist', 'beautician')),
  business_name TEXT NOT NULL,
  gst_no TEXT DEFAULT '',
  document_type TEXT NOT NULL DEFAULT 'business_license',
  document_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'info_requested')),
  reviewer_notes TEXT DEFAULT '',
  reviewed_by TEXT DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Orders & Order Items
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY DEFAULT ('ord_' || replace(gen_random_uuid()::text, '-', '')),
  order_number TEXT UNIQUE NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  user_role TEXT NOT NULL DEFAULT 'general',
  delivery_address TEXT NOT NULL,
  shipping_address JSONB NOT NULL DEFAULT '{}'::jsonb,
  payment_method TEXT NOT NULL DEFAULT 'cod' CHECK (payment_method IN ('cod', 'upi')),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'submitted', 'verified', 'paid', 'failed')),
  upi_reference TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'placed' CHECK (status IN ('placed', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled')),
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  delivery_fee NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  assigned_employee_id TEXT REFERENCES employees(id) ON DELETE SET NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY DEFAULT ('oi_' || replace(gen_random_uuid()::text, '-', '')),
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
  shade_id TEXT REFERENCES product_shades(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  brand_name TEXT DEFAULT '',
  product_image TEXT DEFAULT '',
  shade_name TEXT DEFAULT '',
  sku TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  line_total NUMERIC(12,2) NOT NULL CHECK (line_total >= 0)
);

CREATE TABLE IF NOT EXISTS order_daily_sequences (
  order_date DATE PRIMARY KEY,
  last_seq BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS order_user_sequences (
  user_key TEXT PRIMARY KEY,
  last_seq BIGINT NOT NULL DEFAULT 0
);

-- 10. Notifications (with Read & Clear tracking)
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY DEFAULT ('ntf_' || replace(gen_random_uuid()::text, '-', '')),
  target TEXT NOT NULL DEFAULT 'admin' CHECK (target IN ('admin', 'staff', 'customer')),
  user_id TEXT DEFAULT '',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  is_cleared BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Centralized 30-Day Soft-Delete Recycle Bin
CREATE TABLE IF NOT EXISTS recycle_bin (
  id TEXT PRIMARY KEY DEFAULT ('rec_' || replace(gen_random_uuid()::text, '-', '')),
  module TEXT NOT NULL,
  record_id TEXT NOT NULL,
  record_name TEXT NOT NULL,
  deleted_by_id TEXT NOT NULL,
  deleted_by_name TEXT NOT NULL,
  deleted_by_role TEXT NOT NULL,
  deletion_reason TEXT DEFAULT '',
  record_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'deleted' CHECK (status IN ('deleted', 'restored', 'permanently_deleted')),
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  scheduled_permanent_deletion_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  restored_at TIMESTAMPTZ,
  restored_by TEXT DEFAULT ''
);

-- 12. Excel Upload History (Admin Bulk Product Import Logs)
CREATE TABLE IF NOT EXISTS excel_upload_history (
  id TEXT PRIMARY KEY DEFAULT ('xl_' || replace(gen_random_uuid()::text, '-', '')),
  file_name TEXT NOT NULL DEFAULT '',
  brand_name TEXT DEFAULT '',
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  storage_bucket TEXT DEFAULT 'excel-uploads',
  storage_path TEXT DEFAULT '',
  file_url TEXT DEFAULT '',
  file_base64 TEXT DEFAULT '',
  total_products INTEGER NOT NULL DEFAULT 0,
  imported_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  upload_status TEXT NOT NULL DEFAULT 'completed',
  uploaded_by_id TEXT DEFAULT 'admin',
  uploaded_by_name TEXT DEFAULT 'Administrator',
  import_details JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Customer Search Requests & Search Activity
CREATE TABLE IF NOT EXISTS customer_search_requests (
  id TEXT PRIMARY KEY DEFAULT ('sr_' || replace(gen_random_uuid()::text, '-', '')),
  query TEXT NOT NULL,
  normalized_query TEXT NOT NULL,
  barcode TEXT DEFAULT '',
  is_found BOOLEAN NOT NULL DEFAULT TRUE,
  matched_count INTEGER NOT NULL DEFAULT 0,
  matched_products JSONB NOT NULL DEFAULT '[]'::jsonb,
  search_count INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending',
  user_id TEXT DEFAULT '',
  user_name TEXT DEFAULT 'Guest User',
  user_phone TEXT DEFAULT '',
  user_role TEXT DEFAULT 'Customer',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  latest_searched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Operational & Supporting Tables
CREATE TABLE IF NOT EXISTS branches (
  id TEXT PRIMARY KEY DEFAULT ('br_' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT NOT NULL DEFAULT '',
  code TEXT DEFAULT '',
  address TEXT DEFAULT '',
  city TEXT DEFAULT '',
  state TEXT DEFAULT '',
  pincode TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS abandoned_carts (
  id TEXT PRIMARY KEY DEFAULT ('ac_' || replace(gen_random_uuid()::text, '-', '')),
  user_id TEXT DEFAULT '',
  user_name TEXT DEFAULT '',
  user_phone TEXT DEFAULT '',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  abandoned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employee_permissions (
  id TEXT PRIMARY KEY DEFAULT ('ep_' || replace(gen_random_uuid()::text, '-', '')),
  employee_id TEXT REFERENCES employees(id) ON DELETE CASCADE,
  module TEXT NOT NULL DEFAULT '',
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employee_activity_logs (
  id TEXT PRIMARY KEY DEFAULT ('eal_' || replace(gen_random_uuid()::text, '-', '')),
  employee_id TEXT DEFAULT '',
  employee_name TEXT DEFAULT '',
  employee_email TEXT DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  module TEXT DEFAULT '',
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employee_operations (
  id TEXT PRIMARY KEY DEFAULT ('eop_' || replace(gen_random_uuid()::text, '-', '')),
  employee_id TEXT DEFAULT '',
  employee_name TEXT DEFAULT '',
  operation_type TEXT NOT NULL DEFAULT '',
  module TEXT DEFAULT '',
  entity_type TEXT DEFAULT '',
  entity_id TEXT DEFAULT '',
  record_title TEXT DEFAULT '',
  old_data JSONB,
  new_data JSONB,
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by TEXT DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS upi_payment_verifications (
  id TEXT PRIMARY KEY DEFAULT ('upi_' || replace(gen_random_uuid()::text, '-', '')),
  order_id TEXT DEFAULT '',
  user_id TEXT DEFAULT '',
  user_name TEXT DEFAULT '',
  user_phone TEXT DEFAULT '',
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  utr_number TEXT DEFAULT '',
  screenshot_url TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  submission_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bogo_offers (
  id TEXT PRIMARY KEY DEFAULT ('bogo_' || replace(gen_random_uuid()::text, '-', '')),
  title TEXT NOT NULL DEFAULT '',
  description TEXT DEFAULT '',
  buy_product_id TEXT DEFAULT '',
  get_product_id TEXT DEFAULT '',
  buy_qty INTEGER NOT NULL DEFAULT 1,
  get_qty INTEGER NOT NULL DEFAULT 1,
  discount_percent NUMERIC(5,2) NOT NULL DEFAULT 100,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS favorites (
  id TEXT PRIMARY KEY DEFAULT ('fav_' || replace(gen_random_uuid()::text, '-', '')),
  user_id TEXT NOT NULL DEFAULT '',
  product_id TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_status_history (
  id TEXT PRIMARY KEY DEFAULT ('osh_' || replace(gen_random_uuid()::text, '-', '')),
  order_id TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  notes TEXT DEFAULT '',
  changed_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_fulfillment_activities (
  id TEXT PRIMARY KEY DEFAULT ('ofa_' || replace(gen_random_uuid()::text, '-', '')),
  order_id TEXT DEFAULT '',
  activity_type TEXT NOT NULL DEFAULT '',
  description TEXT DEFAULT '',
  actor_name TEXT DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_delivery_history (
  id TEXT PRIMARY KEY DEFAULT ('odh_' || replace(gen_random_uuid()::text, '-', '')),
  order_id TEXT DEFAULT '',
  delivery_status TEXT NOT NULL DEFAULT '',
  delivered_qty INTEGER NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  updated_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bulk_product_drafts (
  id TEXT PRIMARY KEY DEFAULT ('bpd_' || replace(gen_random_uuid()::text, '-', '')),
  title TEXT DEFAULT '',
  rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bulk_product_draft_chunks (
  id TEXT PRIMARY KEY DEFAULT ('bpdc_' || replace(gen_random_uuid()::text, '-', '')),
  draft_id TEXT DEFAULT '',
  chunk_index INTEGER NOT NULL DEFAULT 0,
  rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bulk_import_jobs (
  id TEXT PRIMARY KEY DEFAULT ('bij_' || replace(gen_random_uuid()::text, '-', '')),
  status TEXT NOT NULL DEFAULT 'pending',
  total_rows INTEGER NOT NULL DEFAULT 0,
  processed_rows INTEGER NOT NULL DEFAULT 0,
  errors JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customer_followups (
  id TEXT PRIMARY KEY DEFAULT ('cf_' || replace(gen_random_uuid()::text, '-', '')),
  user_id TEXT DEFAULT '',
  user_name TEXT DEFAULT '',
  user_phone TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  notes TEXT DEFAULT '',
  next_followup_at TIMESTAMPTZ,
  assigned_to TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customer_followup_history (
  id TEXT PRIMARY KEY DEFAULT ('cfh_' || replace(gen_random_uuid()::text, '-', '')),
  followup_id TEXT DEFAULT '',
  user_id TEXT DEFAULT '',
  action TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  actor_name TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contact_inquiries (
  id TEXT PRIMARY KEY DEFAULT ('inq_' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT NOT NULL DEFAULT '',
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  subject TEXT DEFAULT '',
  message TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_types (
  id TEXT PRIMARY KEY DEFAULT ('pt_' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT UNIQUE NOT NULL,
  slug TEXT DEFAULT '',
  category TEXT DEFAULT '',
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS seo_settings (
  id TEXT PRIMARY KEY DEFAULT 'global',
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  global_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  page_configs JSONB NOT NULL DEFAULT '{}'::jsonb,
  entity_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  sitemap_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS store_settings (
  id TEXT PRIMARY KEY DEFAULT 'global',
  key TEXT DEFAULT '',
  value TEXT DEFAULT '',
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS verification_documents (
  id TEXT PRIMARY KEY DEFAULT ('vdoc_' || replace(gen_random_uuid()::text, '-', '')),
  verification_id TEXT DEFAULT '',
  user_id TEXT DEFAULT '',
  document_type TEXT DEFAULT '',
  document_url TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS verification_history (
  id TEXT PRIMARY KEY DEFAULT ('vhist_' || replace(gen_random_uuid()::text, '-', '')),
  verification_id TEXT DEFAULT '',
  user_id TEXT DEFAULT '',
  action TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  actor_name TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_products_active_cat ON products(category_name, enabled, is_deleted, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_id, enabled, is_deleted);
CREATE INDEX IF NOT EXISTS idx_shades_product ON product_shades(product_id, enabled, is_deleted);
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_target ON notifications(target, is_cleared, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_recycle_bin_status ON recycle_bin(status, scheduled_permanent_deletion_at);
