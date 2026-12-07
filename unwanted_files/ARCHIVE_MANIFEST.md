# Unwanted Files Restoration Manifest

All verified unnecessary, duplicate, obsolete, and backup files have been safely archived here (never permanently deleted).

## 1. Unused Images & Icons (`unused_images/`, `unused_icons/`)

| File Name | Original Location | Archive Location | Reason for Removal | Referenced? | Verification Status |
|---|---|---|---|---|---|
| `category_layer3.jpg` | `admin/public/banners/category_layer3.jpg` | `unwanted_files/unused_images/category_layer3.jpg` | Unused static banner image | No | Verified |
| `category_layer3_b2.jpg` | `admin/public/banners/category_layer3_b2.jpg` | `unwanted_files/unused_images/category_layer3_b2.jpg` | Unused static banner image | No | Verified |
| `featured_layer5.jpg` | `admin/public/banners/featured_layer5.jpg` | `unwanted_files/unused_images/featured_layer5.jpg` | Unused static banner image | No | Verified |
| `featured_layer5_b2.jpg` | `admin/public/banners/featured_layer5_b2.jpg` | `unwanted_files/unused_images/featured_layer5_b2.jpg` | Unused static banner image | No | Verified |
| `hero_layer1_b2.jpg` | `admin/public/banners/hero_layer1_b2.jpg` | `unwanted_files/unused_images/hero_layer1_b2.jpg` | Unused static banner image | No | Verified |
| `promo_layer2_b2.jpg` | `admin/public/banners/promo_layer2_b2.jpg` | `unwanted_files/unused_images/promo_layer2_b2.jpg` | Unused static banner image | No | Verified |
| `small_promo_layer4.jpg` | `admin/public/banners/small_promo_layer4.jpg` | `unwanted_files/unused_images/small_promo_layer4.jpg` | Unused static banner image | No | Verified |
| `small_promo_layer4_b2.jpg` | `admin/public/banners/small_promo_layer4_b2.jpg` | `unwanted_files/unused_images/small_promo_layer4_b2.jpg` | Unused static banner image | No | Verified |
| `favicon.png` | `admin/public/favicon.png` | `unwanted_files/unused_icons/favicon.png` | Unused PNG favicon (`index.html` uses `favicon.svg` & `favicon.ico`) | No | Verified |

## 2. Duplicate Assets (`duplicate_assets/`)

| File Name | Original Location | Archive Location | Reason for Removal | Referenced? | Verification Status |
|---|---|---|---|---|---|
| `admin_src_Assets_Logo.png` | `admin/src/Assets/Logo.png` | `unwanted_files/duplicate_assets/admin_src_Assets_Logo.png` | Unreachable from `main.jsx`; exact SHA-256 duplicate of `admin/public/Logo.png` | No | Verified |

## 3. Obsolete / Duplicate / Destructive SQL (`obsolete_sql/`)

| File Name | Original Location | Archive Location | Reason for Removal | Referenced? | Verification Status |
|---|---|---|---|---|---|
| `002_b2b_verification_migration.sql` | `database/migrations/002_b2b_verification_migration.sql` | `unwanted_files/obsolete_sql/002_b2b_verification_migration.sql` | Duplicates `001`; consolidated into `database/consolidated/` | No | Verified |
| `003_custom_modules_migration.sql` | `database/migrations/003_custom_modules_migration.sql` | `unwanted_files/obsolete_sql/003_custom_modules_migration.sql` | Duplicates `001`; consolidated into `database/consolidated/` | No | Verified |
| `004_inventory_removal_migration.sql` | `database/migrations/004_inventory_removal_migration.sql` | `unwanted_files/obsolete_sql/004_inventory_removal_migration.sql` | One-time destructive schema cleanup | No | Verified |
| `005_remove_all_images_migration.sql` | `database/migrations/005_remove_all_images_migration.sql` | `unwanted_files/obsolete_sql/005_remove_all_images_migration.sql` | One-time image purge script | No | Verified |
| `007_purge_complete_database_data.sql` | `database/migrations/007_purge_complete_database_data.sql` | `unwanted_files/obsolete_sql/007_purge_complete_database_data.sql` | Destructive full-DB data purge script | No | Verified |
| `008_employee_management_workflow.sql` | `database/migrations/008_employee_management_workflow.sql` | `unwanted_files/obsolete_sql/008_employee_management_workflow.sql` | Superseded by `016` and `database/consolidated/` | No | Verified |
| `013_performance_and_scalability_indexes.sql` | `database/migrations/013_performance_and_scalability_indexes.sql` | `unwanted_files/obsolete_sql/013_performance_and_scalability_indexes.sql` | Re-creates `notifications`; indexes moved to `04_indexes.sql` | No | Verified |
| `014_remove_select_category_and_product_type.sql` | `database/migrations/014_remove_select_category_and_product_type.sql` | `unwanted_files/obsolete_sql/014_remove_select_category_and_product_type.sql` | One-time table drop script | No | Verified |
| `baseline_schema.sql` | `database/schemas/baseline_schema.sql` | `unwanted_files/obsolete_sql/baseline_schema.sql` | Duplicate of `001_supabase_schema.sql`; superseded by `database/consolidated/` | No | Verified |

## 4. Unused One-Off Scripts (`unused_scripts/`)

| File Name | Original Location | Archive Location | Reason for Removal | Referenced? | Verification Status |
|---|---|---|---|---|---|
| `audit_all_storage_images.mjs` | `scripts/database/audit_all_storage_images.mjs` | `unwanted_files/unused_scripts/audit_all_storage_images.mjs` | One-off dev storage audit script | No | Verified |
| `inspect_hierarchy.mjs` | `scripts/database/inspect_hierarchy.mjs` | `unwanted_files/unused_scripts/inspect_hierarchy.mjs` | One-off dev inspection script | No | Verified |
| `inspect_products.mjs` | `scripts/database/inspect_products.mjs` | `unwanted_files/unused_scripts/inspect_products.mjs` | One-off dev inspection script | No | Verified |
| `list_storage_folders.mjs` | `scripts/database/list_storage_folders.mjs` | `unwanted_files/unused_scripts/list_storage_folders.mjs` | One-off dev inspection script | No | Verified |
| `map_all_categories_subcategories.mjs` | `scripts/database/map_all_categories_subcategories.mjs` | `unwanted_files/unused_scripts/map_all_categories_subcategories.mjs` | One-off dev inspection script | No | Verified |
| `purge_all_data.cjs` | `scripts/database/purge_all_data.cjs` | `unwanted_files/unused_scripts/purge_all_data.cjs` | Dangerous one-off purge script | No | Verified |
| `update_all_images_in_database.mjs` | `scripts/database/update_all_images_in_database.mjs` | `unwanted_files/unused_scripts/update_all_images_in_database.mjs` | One-off bulk image migration script | No | Verified |
| `verify_all_images_assigned.mjs` | `scripts/database/verify_all_images_assigned.mjs` | `unwanted_files/unused_scripts/verify_all_images_assigned.mjs` | One-off image verification script | No | Verified |

## 5. Backups (`old_backups/`)

| Folder | Original Location | Archive Location | Reason |
|---|---|---|---|
| `archive_original_migrations/` | `database/archive_original_migrations/` | `unwanted_files/old_backups/archive_original_migrations/` | Complete backup of all 27 original migrations + baseline schema prior to consolidation |

## 6. Files Retained for Manual Review (Optional Dev/Benchmark Scripts)
- `tests/load_test_10k_concurrent.mjs` — optional load testing script.
- `scripts/maintenance/benchmark_bulk_import_scale.mjs`, `simulate_concurrency_load.mjs`, and standalone `test_*.mjs` scripts not wired into root `package.json` — retained in `scripts/maintenance/` for manual QA runs.
- `scripts/package_production_apk.cjs`, `inspect_apk.cjs`, `test_apk_runtime_and_checksums.cjs`, `verify_production_release.cjs` — retained for Android APK release packaging.
