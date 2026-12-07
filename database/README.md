# Salbeau Database Setup & Migration Guide

See [DATABASE_MIGRATION_AUDIT_REPORT.md](./DATABASE_MIGRATION_AUDIT_REPORT.md) for the full audit of legacy migrations (`archive_original_migrations/`).

## Consolidated Package (`database/consolidated/`)

Run scripts in exact numerical order:

1. `01_extensions.sql`
2. `02_tables.sql`
3. `03_relationships_constraints.sql`
4. `04_indexes.sql`
5. `05_functions.sql`
6. `06_triggers.sql`
7. `07_rls_policies.sql`
8. `08_seed_data.sql`
9. `09_verification.sql`
10. `10_supabase_platform.sql` *(Supabase projects only — skip on local PostgreSQL)*

## Local PostgreSQL Setup (PostgreSQL 14–17+)

```bash
createdb -U postgres salbeau_local
for f in database/consolidated/0{1..9}_*.sql; do
  psql -U postgres -d salbeau_local -v ON_ERROR_STOP=1 -f "$f"
done
```

PowerShell:
```powershell
createdb -U postgres salbeau_local
Get-ChildItem database/consolidated/0*.sql | Sort-Object Name | ForEach-Object {
  psql -U postgres -d salbeau_local -v ON_ERROR_STOP=1 -f $_.FullName
}
```

## Fresh Supabase Project Setup

1. Open **Supabase Dashboard → SQL Editor** (or use `supabase db push` / `psql "$SUPABASE_DB_URL"`).
2. Execute `01_extensions.sql` through `09_verification.sql` in order.
3. Execute `10_supabase_platform.sql` to create Storage buckets (`brand-logos`, `product-images`, `b2b-documents`, `excel-uploads`), Storage RLS policies, and Realtime publications.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `admin/.env` and `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `app/.env` (never commit `.env` files or `service_role` keys).
