-- ============================================================================
-- 01_extensions.sql
-- Required PostgreSQL Extensions (Compatible with Local PostgreSQL & Supabase)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
