# Database Migration Audit Report & Consolidation Guide

**Audit Date:** 2026-12-07  
**Target Engines:** Local PostgreSQL 14–17+ and Supabase PostgreSQL

---

## 1. Audit Summary of Existing Migration Scripts

We audited all **27 files** in `database/migrations/` (`001`–`029`, with `010` and `011` missing) plus `database/schemas/baseline_schema.sql`. All original files have been safely backed up to `database/archive_original_migrations/`.

### A. Duplicate & Overlapping Scripts
| Script | Overlap / Issue | Resolution |
|---|---|---|
| `database/schemas/baseline_schema.sql` | Duplicates the 16 `CREATE TABLE` statements in `001_supabase_schema.sql`. | Consolidated into `02_tables.sql`. |
| `002_b2b_verification_migration.sql` | Re-creates `b2b_verifications`, `verification_documents`, `verification_history` already in `001`; adds `storage.*` ref. | Consolidated into `02_tables.sql` & `10_supabase_platform.sql`. |
| `003_custom_modules_migration.sql` | Re-creates `customer_search_requests`, `employees`, `employee_permissions`, `employee_activity_logs`, `employee_staged_operations` already in `001`. | Consolidated into `02_tables.sql`. |
| `008_employee_management_workflow.sql` | Re-creates `employee_permissions`, `employee_activity_logs`; defines `generate_next_employee_code()` later overwritten by `016`. | Latest function kept in `05_functions.sql`. |
| `013_performance_and_scalability_indexes.sql` | Re-creates `notifications` (already in `002`). | Indexes merged into `04_indexes.sql`. |

### B. Destructive / One-Time Purge Scripts (Unsafe for Fresh Setup)
| Script | Action | Resolution |
|---|---|---|
| `004_inventory_removal_migration.sql` | Drops/alters inventory columns. | Excluded from fresh setup; archived in `archive_original_migrations/`. |
| `005_remove_all_images_migration.sql` | Clears all image URLs from DB. | Excluded from fresh setup; archived. |
| `007_purge_complete_database_data.sql` | Truncates/deletes all production records. | Excluded from fresh setup; archived. |
| `014_remove_select_category_and_product_type.sql` | Drops `product_types` and `select_categories`. | Excluded from fresh setup; tables omitted from `02_tables.sql`. |

### C. Missing Tables & Schema Gaps Identified from App Code
Scanning all `.from('...')` queries in `admin/src/` and `app/src/` revealed **6 active tables** used by the application that had no `CREATE TABLE` in `001`–`029`:
1. `subcategories` (used in `AdminContext.jsx`, `MainCategoriesManager.jsx`, `BannerManagementPage.jsx`, `AppContext.js`)
2. `favorites` (used in `AppContext.js` wishlist CRUD)
3. `order_status_history` (used in `AdminContext.jsx` order status tracking)
4. `contact_inquiries` (used in `LandingPage.jsx` contact form)
5. `store_settings` (used in `AdminContext.jsx`, `AppContext.js`, `seoService.js`)
6. `employee_operations` (used in `AdminContext.jsx` `fetchEmployeeOperations`)

All 6 tables have been added to `database/consolidated/02_tables.sql` with proper primary keys, types, indexes, triggers, and RLS.

### D. Supabase-Specific Dependencies Isolated
- `auth.uid()`, `auth.role()`, `auth.users` in `006`, `007`, `012`, `015`
- `storage.buckets`, `storage.objects` in `002`, `009`, `012`, `028`
- **Resolution:** Core scripts `01`–`09` use 100% standard PostgreSQL syntax with zero `auth.*` or `storage.*` references. All Supabase Storage buckets, Storage policies, and `supabase_realtime` publications are isolated in `10_supabase_platform.sql`.

---

## 2. Consolidated SQL Package (`database/consolidated/`)

| Order | File | Purpose | Target |
|---:|---|---|---|
| 1 | `01_extensions.sql` | `pgcrypto`, `uuid-ossp`, `pg_trgm` | Local PG & Supabase |
| 2 | `02_tables.sql` | All 40 application tables | Local PG & Supabase |
| 3 | `03_relationships_constraints.sql` | Foreign keys, `UNIQUE`, `CHECK` constraints | Local PG & Supabase |
| 4 | `04_indexes.sql` | B-tree & GIN trigram performance indexes | Local PG & Supabase |
| 5 | `05_functions.sql` | `update_updated_at_column`, `generate_next_employee_code`, `generate_next_brand_number`, `trg_assign_brand_number`, `verify_employee_invitation`, `get_catalog_products_for_user` | Local PG & Supabase |
| 6 | `06_triggers.sql` | Auto `updated_at` & `brand_number` triggers | Local PG & Supabase |
| 7 | `07_rls_policies.sql` | RLS enabled + policies across all 40 tables | Local PG & Supabase |
| 8 | `08_seed_data.sql` | Essential config (`seo_settings`, `store_settings`, `pricing_rules`) | Local PG & Supabase |
| 9 | `09_verification.sql` | Verification queries (tables, FKs, indexes, functions, triggers, RLS) | Local PG & Supabase |
| 10 | `10_supabase_platform.sql` | Storage buckets (`brand-logos`, `product-images`, `b2b-documents`, `excel-uploads`) & `supabase_realtime` | **Supabase Only** |

---

## 3. Core Entity Relationships

- `categories (1) ──< subcategories (N)` (`ON DELETE CASCADE`)
- `brands (1) ──< products (N)` (`ON DELETE SET NULL`)
- `categories (1) ──< products (N)` (`ON DELETE SET NULL`)
- `subcategories (1) ──< products (N)` (`ON DELETE SET NULL`)
- `users (1) ──< addresses (N)` (`ON DELETE CASCADE`)
- `users (1) ──< orders (N)` (`ON DELETE SET NULL`)
- `branches (1) ──< orders (N)` (`ON DELETE SET NULL`)
- `orders (1) ──< order_status_history / order_items_history / order_fulfillment_activities / order_delivery_history / upi_payment_verifications (N)` (`ON DELETE CASCADE`)
- `products (1) ──< favorites (N)` (`ON DELETE CASCADE`, unique `(user_id, product_id)`)
- `b2b_verifications (1) ──< verification_documents / verification_history (N)` (`ON DELETE CASCADE`)
- `employees (1) ──< employee_permissions (1)` (`ON DELETE CASCADE`, unique `employee_id`)
- `bulk_product_drafts (1) ──< bulk_product_draft_chunks (N)` (`ON DELETE CASCADE`)
- `customer_followups (1) ──< customer_followup_history (N)` (`ON DELETE CASCADE`)

---

## 4. Verification Results (Fresh Local PostgreSQL 17.12)

Executed `01_extensions.sql` through `09_verification.sql` with `ON_ERROR_STOP=1` on fresh PostgreSQL 17 databases (`salbeau_test` and `salbeau_test_v2`):
- **40/40 public tables** created with **0 SQL errors**.
- **RLS enabled (`t`)** on all 40 tables.
- **27 triggers** created and verified (`trg_brands_assign_number` generated `BRD-0001` on insert).
- **6 functions** created and verified (`get_catalog_products_for_user(NULL)` returned `general_price` and masked `salon_price` as `NULL`; `generate_next_employee_code()` returned `EMP0001`).
- **Essential seed rows** verified in `seo_settings`, `store_settings`, and `pricing_rules`.
