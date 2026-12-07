-- ============================================================================
-- 04_indexes.sql
-- Consolidated Performance & Scalability Indexes (Idempotent)
-- ============================================================================

-- Users
CREATE INDEX IF NOT EXISTS idx_users_phone ON public.users (phone);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (email);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users (role);
CREATE INDEX IF NOT EXISTS idx_users_b2b_status ON public.users (b2b_status);

-- Categories & Subcategories
CREATE INDEX IF NOT EXISTS idx_categories_sort_order ON public.categories (sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_subcategories_category_id ON public.subcategories (category_id);
CREATE INDEX IF NOT EXISTS idx_subcategories_sort_order ON public.subcategories (sort_order ASC);

-- Brands
CREATE INDEX IF NOT EXISTS idx_brands_enabled_sort ON public.brands (enabled, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_brands_name_trgm ON public.brands USING gin (name gin_trgm_ops);

-- Products
CREATE INDEX IF NOT EXISTS idx_products_created_at ON public.products (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_brand_id ON public.products (brand_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products (category);
CREATE INDEX IF NOT EXISTS idx_products_subcategory ON public.products (subcategory);
CREATE INDEX IF NOT EXISTS idx_products_sku ON public.products (sku);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products (barcode);
CREATE INDEX IF NOT EXISTS idx_products_status_active ON public.products (status, is_active, enabled);
CREATE INDEX IF NOT EXISTS idx_products_channel_visibility ON public.products (channel_visibility);
CREATE INDEX IF NOT EXISTS idx_products_name_trgm ON public.products USING gin (name gin_trgm_ops);

-- Orders & Fulfillment
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders (user_id);
CREATE INDEX IF NOT EXISTS idx_orders_date ON public.orders (date DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_branch_id ON public.orders (branch_id);
CREATE INDEX IF NOT EXISTS idx_orders_delivery_partner ON public.orders (delivery_partner_id);
CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON public.order_status_history (order_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_history_order ON public.order_items_history (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_history_product ON public.order_items_history (product_id);
CREATE INDEX IF NOT EXISTS idx_order_fulfillment_order ON public.order_fulfillment_activities (order_id);
CREATE INDEX IF NOT EXISTS idx_order_delivery_history_order ON public.order_delivery_history (order_id);

-- UPI & Favorites & Carts
CREATE INDEX IF NOT EXISTS idx_upi_verifications_order ON public.upi_payment_verifications (order_id);
CREATE INDEX IF NOT EXISTS idx_upi_verifications_status ON public.upi_payment_verifications (status, submission_date DESC);
CREATE INDEX IF NOT EXISTS idx_favorites_user_id ON public.favorites (user_id);
CREATE INDEX IF NOT EXISTS idx_abandoned_carts_updated ON public.abandoned_carts (updated_at DESC);

-- B2B Verification
CREATE INDEX IF NOT EXISTS idx_b2b_verifications_user ON public.b2b_verifications (user_id);
CREATE INDEX IF NOT EXISTS idx_b2b_verifications_status ON public.b2b_verifications (status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_verification_docs_verif ON public.verification_documents (verification_id);
CREATE INDEX IF NOT EXISTS idx_verification_history_verif ON public.verification_history (verification_id);

-- Employees & Governance
CREATE INDEX IF NOT EXISTS idx_employees_email ON public.employees (email);
CREATE INDEX IF NOT EXISTS idx_employees_branch ON public.employees (branch_id);
CREATE INDEX IF NOT EXISTS idx_employee_logs_created ON public.employee_activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_employee_staged_status ON public.employee_staged_operations (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_employee_operations_status ON public.employee_operations (status, created_at DESC);

-- Notifications, Search, Followups, Banners
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications (user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_search_requests_created ON public.customer_search_requests (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_followups_status_date ON public.customer_followups (status, next_followup_date);
CREATE INDEX IF NOT EXISTS idx_home_banners_layer_active ON public.home_banners (layer, is_active, sort_order ASC);

-- Bulk Drafts & Excel History
CREATE INDEX IF NOT EXISTS idx_bulk_draft_chunks_draft ON public.bulk_product_draft_chunks (draft_id, chunk_index);
CREATE INDEX IF NOT EXISTS idx_excel_upload_history_created ON public.excel_upload_history (created_at DESC);
