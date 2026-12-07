-- ============================================================================
-- 03_relationships_constraints.sql
-- Foreign Keys, Unique Constraints, and Check Constraints (Idempotent)
-- ============================================================================

DO $$
BEGIN
  -- Subcategories -> Categories
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_subcategories_category') THEN
    ALTER TABLE public.subcategories
      ADD CONSTRAINT fk_subcategories_category
      FOREIGN KEY (category_id) REFERENCES public.categories(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  -- Products -> Brands / Categories / Subcategories (SET NULL so catalog survives master edits)
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_products_brand') THEN
    ALTER TABLE public.products
      ADD CONSTRAINT fk_products_brand
      FOREIGN KEY (brand_id) REFERENCES public.brands(id)
      ON DELETE SET NULL NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_products_category') THEN
    ALTER TABLE public.products
      ADD CONSTRAINT fk_products_category
      FOREIGN KEY (category_id) REFERENCES public.categories(id)
      ON DELETE SET NULL NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_products_subcategory') THEN
    ALTER TABLE public.products
      ADD CONSTRAINT fk_products_subcategory
      FOREIGN KEY (subcategory_id) REFERENCES public.subcategories(id)
      ON DELETE SET NULL NOT VALID;
  END IF;

  -- Addresses -> Users
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_addresses_user') THEN
    ALTER TABLE public.addresses
      ADD CONSTRAINT fk_addresses_user
      FOREIGN KEY (user_id) REFERENCES public.users(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  -- Orders -> Users / Branches
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_orders_user') THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT fk_orders_user
      FOREIGN KEY (user_id) REFERENCES public.users(id)
      ON DELETE SET NULL NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_orders_branch') THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT fk_orders_branch
      FOREIGN KEY (branch_id) REFERENCES public.branches(id)
      ON DELETE SET NULL NOT VALID;
  END IF;

  -- Order Child Tables -> Orders
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_order_status_history_order') THEN
    ALTER TABLE public.order_status_history
      ADD CONSTRAINT fk_order_status_history_order
      FOREIGN KEY (order_id) REFERENCES public.orders(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_order_items_history_order') THEN
    ALTER TABLE public.order_items_history
      ADD CONSTRAINT fk_order_items_history_order
      FOREIGN KEY (order_id) REFERENCES public.orders(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_order_fulfillment_order') THEN
    ALTER TABLE public.order_fulfillment_activities
      ADD CONSTRAINT fk_order_fulfillment_order
      FOREIGN KEY (order_id) REFERENCES public.orders(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_order_delivery_history_order') THEN
    ALTER TABLE public.order_delivery_history
      ADD CONSTRAINT fk_order_delivery_history_order
      FOREIGN KEY (order_id) REFERENCES public.orders(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  -- UPI Verifications -> Orders
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_upi_verifications_order') THEN
    ALTER TABLE public.upi_payment_verifications
      ADD CONSTRAINT fk_upi_verifications_order
      FOREIGN KEY (order_id) REFERENCES public.orders(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  -- Favorites -> Users & Products
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_favorites_product') THEN
    ALTER TABLE public.favorites
      ADD CONSTRAINT fk_favorites_product
      FOREIGN KEY (product_id) REFERENCES public.products(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_favorites_user_product') THEN
    ALTER TABLE public.favorites
      ADD CONSTRAINT uq_favorites_user_product UNIQUE (user_id, product_id);
  END IF;

  -- B2B Verification Documents & History -> B2B Verifications
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_verification_docs_verification') THEN
    ALTER TABLE public.verification_documents
      ADD CONSTRAINT fk_verification_docs_verification
      FOREIGN KEY (verification_id) REFERENCES public.b2b_verifications(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_verification_history_verification') THEN
    ALTER TABLE public.verification_history
      ADD CONSTRAINT fk_verification_history_verification
      FOREIGN KEY (verification_id) REFERENCES public.b2b_verifications(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  -- Employee Permissions -> Employees
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_employee_permissions_employee') THEN
    ALTER TABLE public.employee_permissions
      ADD CONSTRAINT fk_employee_permissions_employee
      FOREIGN KEY (employee_id) REFERENCES public.employees(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_employee_permissions_employee') THEN
    ALTER TABLE public.employee_permissions
      ADD CONSTRAINT uq_employee_permissions_employee UNIQUE (employee_id);
  END IF;

  -- Bulk Draft Chunks -> Bulk Drafts
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_bulk_draft_chunks_draft') THEN
    ALTER TABLE public.bulk_product_draft_chunks
      ADD CONSTRAINT fk_bulk_draft_chunks_draft
      FOREIGN KEY (draft_id) REFERENCES public.bulk_product_drafts(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  -- Customer Followup History -> Customer Followups
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_followup_history_followup') THEN
    ALTER TABLE public.customer_followup_history
      ADD CONSTRAINT fk_followup_history_followup
      FOREIGN KEY (followup_id) REFERENCES public.customer_followups(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  -- Check Constraints
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_channel_visibility') THEN
    ALTER TABLE public.products
      ADD CONSTRAINT chk_products_channel_visibility
      CHECK (channel_visibility IN ('both', 'b2b', 'b2c'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_prices_non_negative') THEN
    ALTER TABLE public.products
      ADD CONSTRAINT chk_products_prices_non_negative
      CHECK (mrp >= 0 AND general_price >= 0 AND salon_price >= 0 AND makeup_artist_price >= 0 AND beautician_price >= 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_orders_total_non_negative') THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT chk_orders_total_non_negative
      CHECK (total_amount >= 0);
  END IF;
END $$;
