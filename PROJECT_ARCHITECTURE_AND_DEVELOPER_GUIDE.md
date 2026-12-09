# Salbeau MakeUpStore Platform — Complete Architecture & Developer Guide

> **Version:** `1.0.0`  
> **Stack:** React Native (`0.74.5`) + Expo (`~51.0.0`) Mobile App · React (`18.3.1`) + Vite (`5.2.11`) Admin Web Panel · Supabase (PostgreSQL, Realtime, Storage) · Firebase Cloud Messaging (Android `SalbeauFCM`)

---

## 1. Project Concept & Business Model

**Salbeau** is a hybrid **B2C + B2B Beauty & Cosmetics Commerce Platform** built around a single unified catalog and order pipeline:

1. **B2C Retail Customers (`general`)**: Browse products, shades/variants, and BOGO offers; place COD or UPI orders; track live delivery status; manage saved addresses, wishlist, and recently viewed items.
2. **B2B Trade Professionals (`salon`, `artist`, `beautician`)**:
   - Register with business/studio details, specializations, experience, and optional verification documents (PAN, Aadhaar/Gov ID, Business Registration, GST, Professional License, Business Proof).
   - Start on standard retail pricing until verified by an Admin (`verification_status = 'approved'` and `b2b_verified = true`).
   - Once approved, **role-specific wholesale pricing**, **quantity tier discounts**, and **B2B-targeted banners/purchase options** activate automatically in real time without restarting the app.
3. **Delivery Partners & Staff**: Dedicated staff login (`StaffLoginScreen.js`) and live delivery dashboard (`DeliveryPartnerDashboard.js`) for order pickup, partial/complete/delayed delivery updates, and UPI/COD collection tracking.
4. **Admin & Operations Panel (`admin/`)**: Full web back-office for catalog & variant matrix management, 22-column bulk Excel product import, B2B verification desk, order fulfillment & delivery partner assignment, UPI payment verification, 5-layer banner & BOGO management, reports & exports, employee RBAC governance, and Global SEO management.

---

## 2. High-Level System Architecture

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                              CLIENT APPLICATIONS                           │
├─────────────────────────────────────┬──────────────────────────────────────┤
│   Mobile App (app/)                 │   Admin Web Panel (admin/)           │
│   React Native 0.74.5 / Expo ~51    │   React 18 + Vite + Tailwind CSS     │
│   - AppContext.js (Global State)    │   - AdminContext.jsx (Global State)  │
│   - Persistent Tab Shell (App.js)   │   - Code-split feature pages         │
│   - Native Android SalbeauFCM       │   - Public LandingPage + Private CMS │
└──────────────────┬──────────────────┴──────────────────┬───────────────────┘
                   │                                     │
                   │  Supabase JS Client                 │  Supabase JS + Admin Client
                   ▼                                     ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                        BACKEND & DATA PLATFORM (Supabase)                  │
├────────────────────────────────────────────────────────────────────────────┤
│  - PostgreSQL (40+ tables, triggers, indexes, RLS policies)                │
│  - Supabase Realtime (orders, products, banners, users, notifications)     │
│  - Supabase Storage (`verification-docs` private bucket, product media)    │
└────────────────────────────────────────────────────────────────────────────┘
                   ▲
                   │  Push Notifications (Topic & Token Delivery)
┌──────────────────┴─────────────────────────────────────────────────────────┐
│                    Firebase Cloud Messaging (Android)                      │
│  SalbeauFCMModule.kt · SalbeauFCMPackage.kt · SalbeauFirebaseMessagingService │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Repository & Directory Structure

| Path | Purpose |
|---|---|
| `package.json` | Root workspace scripts (`test`, `validate:mobile`, `test:security`, `test:all`, `build:admin`) |
| `admin/` | React + Vite Admin Dashboard & Public Landing Page |
| `admin/src/App.jsx` | Admin routing, authentication gate, public landing vs private portal (`noindex`) |
| `admin/src/context/AdminContext.jsx` | Central admin state, Supabase sync, B2B actions, catalog/order CRUD |
| `admin/src/components/` | Feature modules (`products/`, `orders/`, `b2b/`, `banners/`, `analytics/`, `seo/`, `governance/`, `payments/`, `categories/`, `brands/`, `media/`) |
| `admin/src/services/` | Backend service modules (`reportsService.js`, `productEngineService.js`, `seoService.js`, `excelUploadHistoryService.js`) |
| `admin/tests/` | Node unit test suites covering Excel validation, reports, banners, delivery, SEO, settings |
| `app/` | React Native / Expo mobile application + native Android project |
| `app/App.js` | Root shell: startup health gate, persistent tabs, `KeyboardAvoidingView`, `BackHandler`, `FloatingCenterTabBar` |
| `app/src/context/AppContext.js` | Central mobile state: auth/session, two-stage catalog loading, cart, orders, B2B status, recently viewed, real-time subscriptions |
| `app/src/features/` | Feature screens (`auth/`, `home/`, `category/`, `search/`, `product/`, `cart/`, `orders/`, `profile/`, `wishlist/`, `offers/`, `staff/`, `splash/`) |
| `app/src/components/` | Shared UI (`PurplleProductCard.js`, `SelectShadeBottomSheet.js`, `PremiumFilterBottomSheet.js`, `FloatingCenterTabBar.js`, `ErrorBoundary.js`, `NetworkStatusBanner.js`, `StartupDiagnosticScreen.js`) |
| `app/src/utils/` | Shared business engines (`b2bVerificationService.js`, `quantityTiersUtils.js`, `purchaseOptionsUtils.js`, `deliveryChargeCalculator.js`, `distanceUtils.js`, `productSearchEngine.js`, `recommendationEngine.js`, `fcmService.js`, `imageOptimizer.js`, `errorReporter.js`, `startupHealthCheck.js`) |
| `app/android/` | Native Android Gradle project (`SalbeauFCMModule.kt`, `SalbeauFCMPackage.kt`, `SalbeauFirebaseMessagingService.kt`, `google-services.json`) |
| `database/consolidated/` | Clean 10-step SQL setup package (`01_extensions.sql` through `10_supabase_platform.sql`) for local PostgreSQL or fresh Supabase |
| `database/migrations/` | Incremental SQL migrations (`006` through `030`) |
| `tests/` | Cross-app mobile lifecycle, startup, B2B pricing, and notification test suites |
| `scripts/` | Security audit (`test_security_audit.mjs`), E2E product/employee/excel tests, APK packaging/verification scripts |

---

## 4. Core Subsystems & How They Work

### 4.1 Authentication, Sessions & Staff Access
- **Customer / B2B Auth Flow:**
  - `RoleSelectionScreen.js` → `MobileLoginScreen.js` → `OtpScreen.js` → (`CompleteProfileScreen.js` or `B2BRegistrationForm.js`) → `HomeScreen.js`.
  - Phone-number lookup (`lookupUserAccountsByPhone` in `AppContext.js`) verifies registration status against `public.users` and restores profile, saved addresses, orders, and B2B verification status.
  - Session state is cached via `app/src/utils/storage.js`. `logout()` immediately resets React state and navigates to `'login'` before clearing persistent storage and FCM tokens in the background.
- **Staff / Delivery Partner Flow:**
  - `StaffLoginScreen.js` authenticates against employee credentials (`staffAuthService.js`) and routes to `DeliveryPartnerDashboard.js`.
- **Admin Governance & RBAC:**
  - Employee accounts, role presets (`operations`, `catalog_manager`, `order_manager`, `customer_support`, `marketing`, `finance`, `custom`), granular permissions, and sensitive-action tags (`delete`, `refund`, `export`, `permissions`) are managed in `admin/src/components/governance/` and `admin/src/utils/permissionEngine.js`.

### 4.2 B2B Verification & Role-Based Dynamic Pricing
- **Mobile Upload & Submission (`B2BVerificationScreen.js`, `b2bVerificationService.js`):**
  - Users can attach documents via Camera, Gallery, or File Manager (JPG, JPEG, PNG, PDF up to 10 MB).
  - Images are compressed via `imageOptimizer.js` (`VERIFICATION_DOC` preset) before uploading to the private `verification-docs` Supabase Storage bucket.
  - If Storage upload is blocked by RLS, `uploadVerificationDocument` generates a portable inline `data:image/...;base64,...` fallback URI (for images ≤ 750 KB) so Admin reviewers can still preview the document. Migration `030_fix_verification_docs_storage_rls.sql` opens `verification-docs` `INSERT`/`SELECT` policies for `anon` and `authenticated`.
- **Admin Review Desk (`admin/src/components/b2b/B2BVerificationPage.jsx`):**
  - `fetchAllB2BVerifications` loads `b2b_verifications`, `verification_documents`, `verification_history`, and enriches records from `public.users` + `registration_details` JSON so professional details, specializations, experience, and full street/professional address are always displayed.
  - Signed URLs for uploaded documents are pre-resolved via `getVerificationDocumentSignedUrl` so thumbnails render directly inside cards, with a **View Full Page** lightbox (`createPortal` to `document.body`, zoom `50%`–`250%`, PDF iframe support).
  - Admin actions (`Approve`, `Reject`, `Request Information`, `Request Documents`, `Suspend`) update `b2b_verifications`, `verification_history`, `notifications`, and `public.users` (`verification_status`, `b2b_verified`) and immediately refresh `reviewApplication`.
- **Pricing Gating & Display (`AppContext.js`, `quantityTiersUtils.js`, `PurplleProductCard.js`, `ProductDetailScreen.js`, `VerificationStatusScreen.js`):**
  - `isUserB2BVerified(profile)` strictly unlocks B2B pricing only when `status === 'verified' || (status === 'approved' && b2b_verified === true)` and not expired.
  - Product cards (`PurplleProductCard.js`) and detail screens display the **role-specific discounted price**, **cut-off MRP (`line-through`)**, and **`% OFF`**.

### 4.3 Catalog, Variants & Bulk Excel Engine
- **Two-Stage Mobile Catalog Loading (`AppContext.js`):**
  - Hydrates cached products/categories/banners immediately for fast startup, then syncs live updates from Supabase in the background and listens to Realtime changes.
- **Admin Catalog & 22-Column Excel Import:**
  - `ProductsCatalogMatrix.jsx` preserves row position when editing products.
  - `BulkProductEntryModal.jsx` + `ExcelImportModal.jsx` support multi-draft auto-save, 22-column header validation, parent-child shade/variant grouping, CWE-1236 formula injection sanitization (`'=` / `'+'` / `'-'` / `'@'`), and upload history logging (`ExcelUploadHistoryPage.jsx`).

### 4.4 Category Hierarchy, Search & Recommendations
- **4-Level Category Navigation (`CategoryScreen.js`):**
  - Level 1: Virtualized `FlatList` of main categories (`CategoryRowCard`).
  - Level 2: `CategoryDetailView.js` (subcategories).
  - Level 3: `SubcategoryView.js` / `ProductListingView.js`.
  - Level 4: Filtered product grid (`filterProductsByHierarchy`).
  - `CategoryScreen` is pre-warmed in `App.js` (`visitedTabs`) via `InteractionManager.runAfterInteractions`, computes its initial `navLevel` synchronously, and guards its `BackHandler` to fire only when `currentScreen === 'category'`.
- **Search & Requests:** `SearchScreen.js` + `productSearchEngine.js` handle instant local search; unmatched queries can be submitted as customer search requests reviewed in `CustomerSearchRequestsPage.jsx` (which includes one-click product creation).

### 4.5 Cart, Checkout, Delivery & Reports
- **Collision-Free Cart Keys (`cartKeyUtils.js`):** Keys combine `productId`, `shade`, and `purchaseOption` so multiple shades or pack sizes coexist cleanly.
- **Distance & Delivery Charges (`distanceUtils.js`, `deliveryChargeCalculator.js`):** Mobile and Admin share the exact same Haversine distance and delivery fee models (`Default Free`, `100% Free`, `Per-Kilometre`, `Fixed`).
- **Checkout & UPI:** `PlaceOrderScreen.js` supports saved/new addresses (with Indian PIN lookup via `pincodeService.js`), COD, and UPI (`CustomerUpiPaymentStatusScreen.js` paired with `UpiPaymentVerificationPage.jsx`).
- **Order Fulfillment & Reports (`OrderManagementTable.jsx`, `OrderDeliveryModal.jsx`, `ReportsManager.jsx`, `reportsService.js`):**
  - Supports Complete, Partial, and Delayed delivery workflows while preserving historical unit prices at purchase time.
  - Reports filter by date/status/branch, attribute revenue accurately, and sanitize CSV/Excel exports.

### 4.6 Navigation & Keyboard Architecture (Mobile)
- **Persistent Tabs (`App.js`):** Primary tabs (`home`, `category`, `search`, `wishlist`, `orders`, `profile`) stay mounted in memory for instant switching.
- **Navigation Stack (`AppContext.js`):** `navigateTo`, `goBack`, and `setCurrentScreen` maintain `navigationHistory` and `currentScreenRef` in sync. Hardware `BackHandler` in `App.js` enforces double-tap-to-exit on root screens (`home`, `login`, `delivery_dashboard`).
- **Keyboard Handling (`app.json`, `App.js`, Form Modals):**
  - Android uses `softwareKeyboardLayoutMode: "resize"` (`adjustResize`), while `App.js` wraps screens in `<KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>` and hides `FloatingCenterTabBar` whenever the keyboard is open.
  - Form `ScrollView`s use `keyboardShouldPersistTaps="handled"`, `keyboardDismissMode="on-drag"`, and `automaticallyAdjustKeyboardInsets={true}`, and `Modal` forms (`PlaceOrderScreen`, `ProfileScreen`) have dedicated `KeyboardAvoidingView` wrappers.

### 4.7 Push Notifications (`SalbeauFCM`)
- Native Android integration in `app/android/app/src/main/java/com/salbeau/`:
  - `SalbeauFCMModule.kt`: Exposes `getFCMToken`, `subscribeToTopic`, `displayNotification`, and `getInitialNotification` to JS.
  - `SalbeauFCMPackage.kt`: Registered in `MainApplication.kt`.
  - `SalbeauFirebaseMessagingService.kt`: Registered in `AndroidManifest.xml`; handles `onNewToken` and `onMessageReceived` (emitting foreground events to JS and posting high-priority notifications to the `salbeau_orders` channel).
- JS bridge in `app/src/utils/fcmService.js` handles token registration, deduplication, and notification tap deep-linking.

### 4.8 SEO & Public Website
- Admin `SeoManagementPage.jsx` + `seoService.js` manage Global SEO settings stored in `seo_settings` (`029_seo_settings.sql`) and generate XML sitemaps, while the private Admin/Staff routes enforce `noindex` and `robots.txt` disallows.

---

## 5. Database Setup & Migrations

### Fresh Setup (Local PostgreSQL or New Supabase Project)
Execute the consolidated scripts in `database/consolidated/` in numeric order:
1. `01_extensions.sql`
2. `02_tables.sql`
3. `03_relationships_constraints.sql`
4. `04_indexes.sql`
5. `05_functions.sql`
6. `06_triggers.sql`
7. `07_rls_policies.sql`
8. `08_seed_data.sql`
9. `09_verification.sql`
10. `10_supabase_platform.sql` *(Supabase-specific Auth/Storage/Realtime setup)*

Incremental migrations live in `database/migrations/` (`006`–`030`), including `029_seo_settings.sql` and `030_fix_verification_docs_storage_rls.sql`.

---

## 6. Common Commands (Development, Testing & Builds)

| Task | Command |
|---|---|
| Run all project test suites | `npm run test:all` |
| Run Admin unit tests (69 tests) | `npm --prefix admin test` |
| Run Mobile & Security validation (23 + 15 tests) | `npm run validate:mobile` |
| Run Security audit only | `npm run test:security` |
| Start Admin dev server | `npm --prefix admin run dev` |
| Build Admin production bundle (`admin/dist/`) | `npm run build:admin` |
| Start Mobile Metro bundler | `npm --prefix app start` |
| Build Android Release APK (from `app/android`) | `.\gradlew assembleRelease` *(use `.\gradlew` in Windows PowerShell)* |

---

## 7. Environment & Security Notes for Future Developers

1. **Never commit `.env` files or secrets.**
   - `admin/.env` requires Supabase URL, anon key, and (for admin-privileged operations) service-role key (`VITE_SUPABASE_*`).
   - `app/.env` requires public Supabase URL and anon key (`EXPO_PUBLIC_SUPABASE_*`). Never place `service_role` keys in `app/`.
2. **Android Firebase:** `app/android/app/google-services.json` must match the Firebase project and package `com.Salbeau`. Rebuild the APK after any Kotlin, `AndroidManifest.xml`, or `build.gradle` change.
3. **B2B Pricing Security:** Never bypass `isUserB2BVerified()` or `sanitizeProductPricingForRole()` on client catalog responses.
4. **CSV / Excel Exports:** Keep CWE-1236 formula sanitization (`=`, `+`, `-`, `@` prefixing) enabled on all exports and imports.
