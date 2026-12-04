-- ============================================================================
-- SALBEAU COSMETICS
-- MIGRATION 027: B2B PRICING SECURITY, EXPIRATION & DOCUMENT METADATA SYNC
-- ============================================================================
-- 1. Adds file_path, mime_type, file_size to public.verification_documents
-- 2. Adds verification_expires_at to public.users and public.b2b_verifications
-- 3. Adds server-side RPC get_catalog_products_for_user(p_user_id TEXT)
--    which checks verification_status, b2b_verified, and expiration on the
--    database side and redacts B2B prices for all unverified customers.
-- ============================================================================

BEGIN;

-- 1. Verification Documents metadata columns for secure Storage & PDF/Image rendering
ALTER TABLE public.verification_documents
    ADD COLUMN IF NOT EXISTS file_path TEXT,
    ADD COLUMN IF NOT EXISTS mime_type TEXT,
    ADD COLUMN IF NOT EXISTS file_size BIGINT;

-- 2. Verification expiration tracking
ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS verification_expires_at TIMESTAMPTZ;

ALTER TABLE public.b2b_verifications
    ADD COLUMN IF NOT EXISTS verification_expires_at TIMESTAMPTZ;

-- 3. Secure Catalog Products RPC:
--    Never exposes B2B prices (salon_price, artist_price, beautician_price)
--    to unverified, pending, rejected, expired, or general customers at the API level.
CREATE OR REPLACE FUNCTION public.get_catalog_products_for_user(p_user_id TEXT DEFAULT NULL)
RETURNS TABLE (
    id TEXT,
    name TEXT,
    brand_id TEXT,
    brand_name TEXT,
    category TEXT,
    subcategory TEXT,
    description TEXT,
    barcode TEXT,
    sku TEXT,
    mrp NUMERIC,
    general_price NUMERIC,
    salon_price NUMERIC,
    artist_price NUMERIC,
    beautician_price NUMERIC,
    image TEXT,
    images JSONB,
    shades JSONB,
    quantity_tiers JSONB,
    additional_info JSONB,
    specifications JSONB,
    enabled BOOLEAN,
    status TEXT,
    channel_visibility TEXT,
    b2b_enabled BOOLEAN,
    b2c_enabled BOOLEAN,
    purchase_options JSONB,
    sort_order INTEGER,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_verified BOOLEAN := FALSE;
BEGIN
    IF p_user_id IS NOT NULL AND length(trim(p_user_id)) > 0 THEN
        SELECT (
            lower(coalesce(u.role, 'general')) IN ('salon', 'artist', 'makeup_artist', 'beautician')
            AND lower(coalesce(u.verification_status, '')) IN ('approved', 'verified')
            AND coalesce(u.b2b_verified, FALSE) = TRUE
            AND (u.verification_expires_at IS NULL OR u.verification_expires_at > NOW())
        )
        INTO v_is_verified
        FROM public.users u
        WHERE u.id = p_user_id
        LIMIT 1;
    END IF;

    RETURN QUERY
    SELECT
        p.id::TEXT,
        p.name::TEXT,
        p.brand_id::TEXT,
        p.brand_name::TEXT,
        p.category::TEXT,
        p.subcategory::TEXT,
        p.description::TEXT,
        p.barcode::TEXT,
        p.sku::TEXT,
        p.mrp,
        p.general_price,
        CASE WHEN v_is_verified THEN p.salon_price ELSE p.general_price END AS salon_price,
        CASE WHEN v_is_verified THEN p.artist_price ELSE p.general_price END AS artist_price,
        CASE WHEN v_is_verified THEN p.beautician_price ELSE p.general_price END AS beautician_price,
        p.image::TEXT,
        to_jsonb(p.images),
        to_jsonb(p.shades),
        CASE
            WHEN v_is_verified THEN to_jsonb(p.quantity_tiers)
            ELSE jsonb_build_object('general', coalesce(to_jsonb(p.quantity_tiers)->'general', '[]'::jsonb), 'salon', '[]'::jsonb, 'artist', '[]'::jsonb, 'beautician', '[]'::jsonb)
        END AS quantity_tiers,
        to_jsonb(p.additional_info),
        to_jsonb(p.specifications),
        p.enabled,
        p.status::TEXT,
        coalesce(p.channel_visibility, 'both')::TEXT,
        coalesce(p.b2b_enabled, TRUE),
        coalesce(p.b2c_enabled, TRUE),
        to_jsonb(p.purchase_options),
        p.sort_order,
        p.created_at
    FROM public.products p
    ORDER BY p.created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_catalog_products_for_user(TEXT) TO anon, authenticated;

COMMIT;
