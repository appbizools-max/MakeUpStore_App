-- ==============================================================================
-- SALBEAU ENTERPRISE REPORTS, FOLLOW-UP SYSTEM & FULFILLMENT TRACKING MIGRATION
-- Migration: 021_reports_followups_and_fulfillment_tracking.sql
-- ==============================================================================
-- Covers:
--   1. Product/Category configurable repeat-purchase follow-up intervals
--   2. Normalized historical order_items_history (preserves price/SKU/name at purchase)
--   3. Customer follow-ups & immutable customer_followup_history
--   4. Exact employee packing / dispatch / delivery activity attribution
--   5. Server-side reporting indexes & RLS policies
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. CONFIGURABLE REPEAT-PURCHASE INTERVALS (SMART FOLLOW-UP)
-- ------------------------------------------------------------------------------
ALTER TABLE public.products
ADD COLUMN IF NOT EXISTS followup_interval_days INTEGER DEFAULT 30;

ALTER TABLE public.categories
ADD COLUMN IF NOT EXISTS followup_interval_days INTEGER DEFAULT 30;

-- ------------------------------------------------------------------------------
-- 2. HISTORICAL ORDER ITEMS LEDGER (PRESERVES PRICE / NAME / SKU AT PURCHASE)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_items_history (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    customer_id TEXT,
    customer_name TEXT,
    customer_phone TEXT,
    product_id TEXT,
    product_name_at_purchase TEXT NOT NULL,
    sku_at_purchase TEXT,
    barcode_at_purchase TEXT,
    category TEXT,
    brand TEXT,
    shade_name TEXT,
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price_at_purchase NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    discount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    tax NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    line_total NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    order_status TEXT DEFAULT 'placed',
    payment_status TEXT DEFAULT 'pending',
    delivery_status TEXT DEFAULT 'pending',
    purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_oih_order_id ON public.order_items_history(order_id);
CREATE INDEX IF NOT EXISTS idx_oih_customer_id ON public.order_items_history(customer_id);
CREATE INDEX IF NOT EXISTS idx_oih_product_id ON public.order_items_history(product_id);
CREATE INDEX IF NOT EXISTS idx_oih_purchased_at ON public.order_items_history(purchased_at DESC);
CREATE INDEX IF NOT EXISTS idx_oih_sku ON public.order_items_history(sku_at_purchase);
CREATE INDEX IF NOT EXISTS idx_oih_barcode ON public.order_items_history(barcode_at_purchase);
CREATE INDEX IF NOT EXISTS idx_oih_category ON public.order_items_history(category);
CREATE INDEX IF NOT EXISTS idx_oih_brand ON public.order_items_history(brand);

ALTER TABLE public.order_items_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read order_items_history" ON public.order_items_history;
CREATE POLICY "Allow read order_items_history" ON public.order_items_history
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow insert order_items_history" ON public.order_items_history;
CREATE POLICY "Allow insert order_items_history" ON public.order_items_history
    FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update order_items_history" ON public.order_items_history;
CREATE POLICY "Allow update order_items_history" ON public.order_items_history
    FOR UPDATE USING (true) WITH CHECK (true);

-- Backfill existing orders.items JSONB safely (idempotent)
DO $$
DECLARE
    ord RECORD;
    item JSONB;
    idx INTEGER;
    item_id TEXT;
    qty INTEGER;
    u_price NUMERIC(10,2);
    disc NUMERIC(10,2);
BEGIN
    FOR ord IN SELECT * FROM public.orders WHERE jsonb_typeof(items) = 'array' LOOP
        idx := 0;
        FOR item IN SELECT * FROM jsonb_array_elements(ord.items) LOOP
            idx := idx + 1;
            item_id := ord.id || '_item_' || idx::TEXT;
            qty := COALESCE((item->>'quantity')::INTEGER, 1);
            u_price := COALESCE((item->>'unitPrice')::NUMERIC, (item->>'unit_price')::NUMERIC, 0);
            disc := COALESCE((item->>'discount')::NUMERIC, 0);

            INSERT INTO public.order_items_history (
                id,
                order_id,
                customer_id,
                customer_name,
                customer_phone,
                product_id,
                product_name_at_purchase,
                sku_at_purchase,
                barcode_at_purchase,
                category,
                brand,
                shade_name,
                quantity,
                unit_price_at_purchase,
                discount,
                tax,
                line_total,
                order_status,
                payment_status,
                delivery_status,
                purchased_at
            ) VALUES (
                item_id,
                ord.id,
                ord.user_id,
                ord.user_name,
                ord.phone,
                COALESCE(item->'product'->>'id', item->>'productId', item->>'product_id'),
                COALESCE(item->'product'->>'name', item->>'productName', item->>'name', 'Cosmetics Item'),
                COALESCE(item->>'sku', item->'product'->>'sku', ''),
                COALESCE(item->>'barcode', item->'product'->>'barcode', ''),
                COALESCE(item->'product'->>'category', item->>'category', ''),
                COALESCE(item->'product'->>'brandName', item->'product'->>'brand', item->>'brand', ''),
                COALESCE(item->>'shadeName', item->>'variantName', ''),
                qty,
                u_price,
                disc,
                0,
                GREATEST(0, (qty * u_price) - disc),
                COALESCE(item->>'status', ord.status, 'placed'),
                COALESCE(ord.payment_status, 'pending'),
                COALESCE(ord.status, 'placed'),
                COALESCE(ord.date, ord.created_at, NOW())
            )
            ON CONFLICT (id) DO NOTHING;
        END LOOP;
    END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 3. CUSTOMER FOLLOW-UPS & IMMUTABLE FOLLOW-UP HISTORY
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_followups (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    customer_name TEXT,
    customer_phone TEXT,
    product_id TEXT NOT NULL,
    product_name TEXT,
    order_id TEXT,
    employee_id TEXT,
    employee_name TEXT,
    followup_date DATE,
    contact_date TIMESTAMPTZ,
    contact_method TEXT DEFAULT 'phone',
    status TEXT NOT NULL DEFAULT 'Not Contacted',
    notes TEXT,
    next_followup_date DATE,
    created_by TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_customer_product_followup UNIQUE (customer_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_cf_customer_id ON public.customer_followups(customer_id);
CREATE INDEX IF NOT EXISTS idx_cf_product_id ON public.customer_followups(product_id);
CREATE INDEX IF NOT EXISTS idx_cf_employee_id ON public.customer_followups(employee_id);
CREATE INDEX IF NOT EXISTS idx_cf_status ON public.customer_followups(status);
CREATE INDEX IF NOT EXISTS idx_cf_next_date ON public.customer_followups(next_followup_date);

ALTER TABLE public.customer_followups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read customer_followups" ON public.customer_followups;
CREATE POLICY "Allow read customer_followups" ON public.customer_followups
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow insert customer_followups" ON public.customer_followups;
CREATE POLICY "Allow insert customer_followups" ON public.customer_followups
    FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update customer_followups" ON public.customer_followups;
CREATE POLICY "Allow update customer_followups" ON public.customer_followups
    FOR UPDATE USING (true) WITH CHECK (true);

-- Append-only immutable history table (never overwrites previous call logs)
CREATE TABLE IF NOT EXISTS public.customer_followup_history (
    id TEXT PRIMARY KEY,
    followup_id TEXT NOT NULL,
    customer_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    order_id TEXT,
    employee_id TEXT,
    employee_name TEXT,
    contact_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    contact_method TEXT DEFAULT 'phone',
    status TEXT NOT NULL,
    notes TEXT,
    next_followup_date DATE,
    created_by TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cfh_followup_id ON public.customer_followup_history(followup_id);
CREATE INDEX IF NOT EXISTS idx_cfh_customer_product ON public.customer_followup_history(customer_id, product_id);
CREATE INDEX IF NOT EXISTS idx_cfh_contact_date ON public.customer_followup_history(contact_date DESC);

ALTER TABLE public.customer_followup_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read customer_followup_history" ON public.customer_followup_history;
CREATE POLICY "Allow read customer_followup_history" ON public.customer_followup_history
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow insert customer_followup_history" ON public.customer_followup_history;
CREATE POLICY "Allow insert customer_followup_history" ON public.customer_followup_history
    FOR INSERT WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 4. EMPLOYEE FULFILLMENT ACTIVITY ATTRIBUTION (PACKING / DISPATCH / DELIVERY)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_fulfillment_activities (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    employee_id TEXT NOT NULL,
    employee_name TEXT,
    activity_type TEXT NOT NULL CHECK (activity_type IN ('packing', 'dispatch', 'delivery')),
    product_id TEXT,
    product_name TEXT,
    customer_id TEXT,
    customer_name TEXT,
    quantity INTEGER NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'completed',
    notes TEXT,
    activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ofa_order_id ON public.order_fulfillment_activities(order_id);
CREATE INDEX IF NOT EXISTS idx_ofa_employee_id ON public.order_fulfillment_activities(employee_id);
CREATE INDEX IF NOT EXISTS idx_ofa_activity_type ON public.order_fulfillment_activities(activity_type);
CREATE INDEX IF NOT EXISTS idx_ofa_activity_at ON public.order_fulfillment_activities(activity_at DESC);

ALTER TABLE public.order_fulfillment_activities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read order_fulfillment_activities" ON public.order_fulfillment_activities;
CREATE POLICY "Allow read order_fulfillment_activities" ON public.order_fulfillment_activities
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow insert order_fulfillment_activities" ON public.order_fulfillment_activities;
CREATE POLICY "Allow insert order_fulfillment_activities" ON public.order_fulfillment_activities
    FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update order_fulfillment_activities" ON public.order_fulfillment_activities;
CREATE POLICY "Allow update order_fulfillment_activities" ON public.order_fulfillment_activities
    FOR UPDATE USING (true) WITH CHECK (true);

NOTIFY pgrst, 'reload schema';

COMMIT;
