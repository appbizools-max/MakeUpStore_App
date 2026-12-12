import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('1. SQL migration 031 defines recycle_bin, soft-delete columns, RPCs, and 30-day pg_cron cleanup', () => {
  const sql = readSrc('database/migrations/031_recycle_bin_soft_delete.sql');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.recycle_bin/);
  assert.match(sql, /scheduled_permanent_deletion_at TIMESTAMPTZ NOT NULL DEFAULT \(NOW\(\) \+ INTERVAL '30 days'\)/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.soft_delete_record/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.restore_recycle_bin_record/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.permanently_delete_recycle_bin_record/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.cleanup_expired_recycle_bin_records/);
  assert.match(sql, /Access denied: Employees cannot permanently delete records/);
  assert.match(sql, /WHERE deletion_status = 'deleted'\s+AND scheduled_permanent_deletion_at <= NOW\(\)/);
});

test('2. Permission & security guards: Employees cannot access Recycle Bin or permanently delete', async () => {
  const { canAccessTab } = await import('../admin/src/utils/permissionEngine.js');
  const { assertAdminActor, assertCanDeleteModule } = await import('../admin/src/services/recycleBinService.js');

  const adminUser = { id: 'admin_1', name: 'Super Admin', role: 'admin' };
  const employeeWithDelete = {
    id: 'emp_1',
    name: 'Priya Sharma',
    role: 'employee',
    permissions: { customers: { enabled: true, actions: { view: true, delete: true } } },
  };
  const employeeNoDelete = {
    id: 'emp_2',
    name: 'Ravi Kumar',
    role: 'employee',
    permissions: { customers: { enabled: true, actions: { view: true, delete: false } } },
  };

  assert.equal(canAccessTab('recycle_bin', adminUser), true);
  assert.equal(canAccessTab('recycle_bin', employeeWithDelete), false);
  assert.equal(canAccessTab('restore_data', employeeWithDelete), false);

  assert.throws(() => assertAdminActor(employeeWithDelete, 'permanently delete records'), /Access denied/);
  assert.throws(() => assertAdminActor(employeeWithDelete, 'restore deleted records'), /Access denied/);
  assert.throws(() => assertCanDeleteModule(employeeNoDelete, 'customers'), /Permission denied/);
  assert.equal(assertCanDeleteModule(employeeWithDelete, 'customers').role, 'employee');
});

test('3. IST formatting and 30-day retention countdown calculations', async () => {
  const { formatISTDateTime, computeDaysRemaining } = await import('../admin/src/services/recycleBinService.js');

  const now = new Date('2026-12-01T00:00:00.000Z');
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const expired = new Date(now.getTime() - 1000).toISOString();

  assert.equal(computeDaysRemaining(in30Days, now), 30);
  assert.equal(computeDaysRemaining(expired, now), 0);
  assert.match(formatISTDateTime(now.toISOString()), /IST$/);
});

test('4. Global soft-delete wiring across AdminContext and Mobile App exclusion/restoration', () => {
  const adminCtx = readSrc('admin/src/context/AdminContext.jsx');
  const mobileCtx = readSrc('app/src/context/AppContext.js');
  const restorePage = readSrc('admin/src/components/governance/RestoreDataPage.jsx');
  const sidebar = readSrc('admin/src/components/common/AdminSidebar.jsx');
  const adminApp = readSrc('admin/src/App.jsx');

  // All AdminContext delete handlers route through softDeleteRecord
  assert.match(adminCtx, /moduleName:\s*'brands'/);
  assert.match(adminCtx, /moduleName:\s*'orders'/);
  assert.match(adminCtx, /moduleName:\s*'abandoned_carts'/);
  assert.match(adminCtx, /moduleName:\s*'customers'/);
  assert.match(adminCtx, /moduleName:\s*'products'/);
  assert.match(adminCtx, /moduleName:\s*'categories'/);
  assert.match(adminCtx, /moduleName:\s*'subcategories'/);
  assert.match(adminCtx, /moduleName:\s*'employees'/);
  assert.match(adminCtx, /moduleName:\s*'banners'/);
  assert.match(adminCtx, /moduleName:\s*'branches'/);

  // Deleted records excluded from Admin & Mobile active screens
  assert.match(adminCtx, /u\.is_deleted !== true/);
  assert.match(adminCtx, /p\.is_deleted !== true/);
  assert.match(mobileCtx, /if \(!p \|\| p\.is_deleted === true\) return null;/);
  assert.match(mobileCtx, /if \(payload\.new\?\.is_deleted === true\)/);

  // Restore Data page & Admin-only sidebar/route wired
  assert.match(restorePage, /Restore Selected/);
  assert.match(restorePage, /Confirm Permanent Deletion/);
  assert.match(sidebar, /id:\s*'recycle_bin'/);
  assert.match(adminApp, /activeTab === 'recycle_bin' && !isEmployeeUser\(currentAuthUser\)/);
});
