-- ============================================================================
-- 05_functions.sql
-- Consolidated PostgreSQL Functions & RPCs (Local PostgreSQL & Supabase)
-- ============================================================================

-- 1. Generic updated_at timestamp helper
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 2. Auto-generate sequential employee code (EMP0001, EMP0002, ...)
CREATE OR REPLACE FUNCTION public.generate_next_employee_code()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  max_num INTEGER := 0;
BEGIN
  SELECT COALESCE(
    MAX(
      NULLIF(REGEXP_REPLACE(COALESCE(employee_code, ''), '[^0-9]', '', 'g'), '')::INTEGER
    ),
    0
  )
  INTO max_num
  FROM public.employees;

  RETURN 'EMP' || LPAD((max_num + 1)::TEXT, 4, '0');
END;
$$;

-- 3. Auto-generate sequential brand number (BRD-0001, BRD-0002, ...)
CREATE OR REPLACE FUNCTION public.generate_next_brand_number()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  max_num INTEGER := 0;
BEGIN
  SELECT COALESCE(
    MAX(
      NULLIF(REGEXP_REPLACE(COALESCE(brand_number, ''), '[^0-9]', '', 'g'), '')::INTEGER
    ),
    0
  )
  INTO max_num
  FROM public.brands
  WHERE id NOT LIKE 'app_%' AND id NOT LIKE 'salbeau_%';

  RETURN 'BRD-' || LPAD((max_num + 1)::TEXT, 4, '0');
END;
$$;

-- 4. Trigger function to assign brand_number on INSERT if omitted
CREATE OR REPLACE FUNCTION public.trg_assign_brand_number()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF (NEW.brand_number IS NULL OR BTRIM(NEW.brand_number) = '')
     AND NEW.id NOT LIKE 'app_%'
     AND NEW.id NOT LIKE 'salbeau_%' THEN
    NEW.brand_number := public.generate_next_brand_number();
  END IF;
  RETURN NEW;
END;
$$;

-- 5. Verify employee invitation token
CREATE OR REPLACE FUNCTION public.verify_employee_invitation(p_email TEXT, p_token TEXT)
RETURNS TABLE(employee_id TEXT, name TEXT, role TEXT, status TEXT)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT e.id, e.name, e.role, e.invitation_status
  FROM public.employees e
  WHERE LOWER(e.email) = LOWER(p_email)
    AND e.invitation_token = p_token
    AND e.is_active = TRUE;
END;
$$;

-- 6. Security-hardened role-gated product catalog query (never exposes B2B prices to unverified/general users)
CREATE OR REPLACE FUNCTION public.get_catalog_products_for_user(p_user_id TEXT DEFAULT NULL)
RETURNS TABLE(
  id TEXT,
  name TEXT,
  brand_id TEXT,
  brand_name TEXT,
  category TEXT,
  subcategory TEXT,
  mrp NUMERIC,
  general_price NUMERIC,
  salon_price NUMERIC,
  makeup_artist_price NUMERIC,
  beautician_price NUMERIC,
  channel_visibility TEXT,
  image TEXT,
  shades JSONB,
  purchase_options JSONB
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_is_b2b BOOLEAN := FALSE;
BEGIN
  IF p_user_id IS NOT NULL AND BTRIM(p_user_id) <> '' THEN
    SELECT (
      u.verified_b2b = TRUE
      AND LOWER(COALESCE(u.b2b_status, '')) = 'approved'
      AND LOWER(COALESCE(u.role, 'general')) IN ('salon', 'makeup_artist', 'beautician')
      AND (u.b2b_expiry_date IS NULL OR u.b2b_expiry_date > NOW())
    )
    INTO v_is_b2b
    FROM public.users u
    WHERE u.id = p_user_id;
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.name,
    p.brand_id,
    p.brand_name,
    p.category,
    p.subcategory,
    p.mrp,
    p.general_price,
    CASE WHEN COALESCE(v_is_b2b, FALSE) THEN p.salon_price ELSE NULL END AS salon_price,
    CASE WHEN COALESCE(v_is_b2b, FALSE) THEN p.makeup_artist_price ELSE NULL END AS makeup_artist_price,
    CASE WHEN COALESCE(v_is_b2b, FALSE) THEN p.beautician_price ELSE NULL END AS beautician_price,
    p.channel_visibility,
    p.image,
    p.shades,
    p.purchase_options
  FROM public.products p
  WHERE p.is_active = TRUE
    AND p.enabled = TRUE
    AND (
      p.channel_visibility = 'both'
      OR (COALESCE(v_is_b2b, FALSE) AND p.channel_visibility = 'b2b')
      OR (NOT COALESCE(v_is_b2b, FALSE) AND p.channel_visibility = 'b2c')
    )
  ORDER BY p.sort_order ASC, p.created_at DESC;
END;
$$;
