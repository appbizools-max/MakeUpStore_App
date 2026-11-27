-- ==============================================================================
-- SALBEAU SIMPLIFIED ORDER DELIVERY, PARTIAL DELIVERY & DELAY TRACKING MIGRATION
-- Migration: 022_simplified_delivery_and_history.sql
-- ==============================================================================

BEGIN;

-- 1. Add delivery schedule, delay, and immutable delivery history columns to public.orders
ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS expected_delivery_date DATE,
ADD COLUMN IF NOT EXISTS expected_delivery_time TEXT,
ADD COLUMN IF NOT EXISTS original_expected_delivery_date DATE,
ADD COLUMN IF NOT EXISTS delay_reason TEXT,
ADD COLUMN IF NOT EXISTS delay_notes TEXT,
ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS delivery_notes TEXT,
ADD COLUMN IF NOT EXISTS delivery_history JSONB DEFAULT '[]'::jsonb;

-- 2. Create immutable order_delivery_history table for batch-wise delivery & delay logs
CREATE TABLE IF NOT EXISTS public.order_delivery_history (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    status TEXT NOT NULL,
    action_type TEXT NOT NULL CHECK (action_type IN ('complete_delivery', 'partial_delivery', 'remaining_delivery', 'delay_reported', 'status_update')),
    delivered_items JSONB DEFAULT '[]'::jsonb,
    total_ordered_qty INTEGER NOT NULL DEFAULT 0,
    total_delivered_qty INTEGER NOT NULL DEFAULT 0,
    total_remaining_qty INTEGER NOT NULL DEFAULT 0,
    reason TEXT,
    notes TEXT,
    expected_delivery_date DATE,
    expected_delivery_time TEXT,
    updated_by_id TEXT,
    updated_by_name TEXT,
    notification_sent BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_odh_order_id ON public.order_delivery_history(order_id);
CREATE INDEX IF NOT EXISTS idx_odh_status ON public.order_delivery_history(status);
CREATE INDEX IF NOT EXISTS idx_odh_created_at ON public.order_delivery_history(created_at DESC);

ALTER TABLE public.order_delivery_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read order_delivery_history" ON public.order_delivery_history;
CREATE POLICY "Allow read order_delivery_history" ON public.order_delivery_history
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow insert order_delivery_history" ON public.order_delivery_history;
CREATE POLICY "Allow insert order_delivery_history" ON public.order_delivery_history
    FOR INSERT WITH CHECK (true);

NOTIFY pgrst, 'reload schema';

COMMIT;
