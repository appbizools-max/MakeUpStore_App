-- =========================================================================
-- MIGRATION 026: Branch & Customer Address Latitude/Longitude Coordinates
-- Enables Haversine distance calculation for dynamic per-km delivery charges
-- =========================================================================

ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'addresses'
  ) THEN
    ALTER TABLE public.addresses
      ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
      ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'customer_addresses'
  ) THEN
    ALTER TABLE public.customer_addresses
      ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
      ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
  END IF;
END $$;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS distance_km DOUBLE PRECISION;

-- Seed / update primary Visakhapatnam branch with exact coordinates (Opp. Lions Club of Visakhapatnam)
INSERT INTO public.branches (id, name, code, address, city, state, pin_code, latitude, longitude, is_active)
VALUES (
  'br_vizag_main',
  'Salbeau Cosmetics - Visakhapatnam',
  'BR-VIZAG-01',
  'Door No. 10-50-51, Waltair Main Rd, Opp. Lions Club Of Visakhapatnam, Ram Nagar, Visakhapatnam, Andhra Pradesh 530002',
  'Visakhapatnam',
  'Andhra Pradesh',
  '530002',
  17.71911,
  83.31130,
  true
)
ON CONFLICT (code) DO UPDATE SET
  address = EXCLUDED.address,
  city = EXCLUDED.city,
  state = EXCLUDED.state,
  pin_code = EXCLUDED.pin_code,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  is_active = true,
  updated_at = NOW();
\
