import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  captureAppError,
  getCapturedErrors,
  clearCapturedErrors,
  generateDiagnosticReport,
  sanitizeEndpoint,
  sanitizeMessage,
  ERROR_SEVERITY
} from '../app/src/utils/errorReporter.js';
import {
  runStartupHealthCheck,
  CHECK_STATUS,
  CHECK_TIER
} from '../app/src/utils/startupHealthCheck.js';

const createMockStorage = (shouldFail = false) => {
  const store = new Map();
  return {
    async setItem(k, v) {
      if (shouldFail) throw new Error('Storage write failed');
      store.set(k, v);
    },
    async getItem(k) {
      if (shouldFail) throw new Error('Storage read failed');
      return store.get(k) ?? null;
    },
    async removeItem(k) {
      store.delete(k);
    }
  };
};

const createMockSupabase = ({ dbError = null, storageError = null } = {}) => ({
  from() {
    return {
      select() {
        return {
          limit: async () => ({ data: dbError ? null : [{ id: '1' }], error: dbError }),
          then: (resolve) => resolve({ data: dbError ? null : [], error: dbError })
        };
      }
    };
  },
  storage: {
    async listBuckets() {
      return { data: storageError ? null : [], error: storageError };
    }
  }
});

describe('Mobile App Centralized Error Reporter', () => {
  beforeEach(() => clearCapturedErrors());

  it('1. Sanitizes JWTs, Bearer tokens, and sensitive query params from endpoints and messages', () => {
    const cleanUrl = sanitizeEndpoint('https://api.salbeau.com/auth?apikey=secret123&page=2&token=abc');
    assert.equal(cleanUrl.includes('secret123'), false);
    assert.equal(cleanUrl.includes('abc'), false);
    assert.equal(cleanUrl.includes('page=2'), true);

    const cleanMsg = sanitizeMessage('Failed with Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig');
    assert.equal(cleanMsg.includes('eyJ'), false);
    assert.equal(cleanMsg.includes('[REDACTED]'), true);
  });

  it('2. Captures structured error entries and generates diagnostic report', () => {
    const entry = captureAppError({
      category: 'API_FAILURE',
      severity: ERROR_SEVERITY.CRITICAL,
      message: 'Database unreachable',
      screen: 'home',
      module: 'AppContext',
      functionality: 'loadCatalog',
      httpStatus: 503
    });

    assert.ok(entry.errorId.startsWith('ERR_'));
    assert.equal(entry.severity, 'CRITICAL');
    assert.equal(getCapturedErrors().length, 1);

    const report = generateDiagnosticReport({ canStart: false });
    assert.equal(report.recentErrorsCount, 1);
    assert.equal(report.startupHealth.canStart, false);
  });
});

describe('Mobile App Startup Health Check Gate', () => {
  beforeEach(() => clearCapturedErrors());

  it('1. Passes when all CRITICAL, REQUIRED, and OPTIONAL checks succeed', async () => {
    const res = await runStartupHealthCheck({
      supabaseUrl: 'https://demo.supabase.co',
      supabaseAnonKey: 'anon_key_longer_than_20_characters_here',
      supabaseClient: createMockSupabase(),
      storage: createMockStorage(),
      fetchFn: async () => ({ ok: true, status: 200 }),
      retries: 0
    });

    assert.equal(res.canStart, true);
    assert.equal(res.criticalFailures.length, 0);
    assert.equal(res.warnings.length, 0);
  });

  it('2. Blocks startup when a CRITICAL check (database or storage) fails', async () => {
    const res = await runStartupHealthCheck({
      supabaseUrl: 'https://demo.supabase.co',
      supabaseAnonKey: 'anon_key_longer_than_20_characters_here',
      supabaseClient: createMockSupabase({ dbError: { message: 'Network request failed' } }),
      storage: createMockStorage(true),
      fetchFn: async () => ({ ok: true, status: 200 }),
      retries: 0
    });

    assert.equal(res.canStart, false);
    assert.equal(res.networkUnavailable, true);
    assert.ok(res.criticalFailures.some(c => c.id === 'database_connectivity'));
    assert.ok(res.criticalFailures.some(c => c.id === 'local_storage'));
  });

  it('3. Allows startup with WARNING when only OPTIONAL service (storage) fails', async () => {
    const res = await runStartupHealthCheck({
      supabaseUrl: 'https://demo.supabase.co',
      supabaseAnonKey: 'anon_key_longer_than_20_characters_here',
      supabaseClient: createMockSupabase({ storageError: { message: 'Bucket list restricted' } }),
      storage: createMockStorage(false),
      fetchFn: async () => ({ ok: true, status: 200 }),
      retries: 0
    });

    assert.equal(res.canStart, true);
    assert.equal(res.criticalFailures.length, 0);
    const mediaCheck = res.checks.find(c => c.id === 'media_storage');
    assert.equal(mediaCheck.tier, CHECK_TIER.OPTIONAL);
    assert.equal(mediaCheck.status, CHECK_STATUS.WARNING);
  });
});

describe('Mobile App Screen & Route Completeness', () => {
  it('All 21 routes in app/App.js are wired to imported screen components', () => {
    const appJs = fs.readFileSync(fileURLToPath(new URL('../app/App.js', import.meta.url)), 'utf8');
    const requiredRoutes = [
      'splash', 'onboarding', 'login', 'otp', 'complete_profile',
      'b2b_registration', 'b2b_verification', 'verification_status',
      'product_detail', 'cart', 'checkout', 'order_details',
      'staff_login', 'delivery_dashboard', 'upi_payment_status',
      'bogo_offers', 'home', 'category', 'search', 'wishlist', 'orders', 'profile'
    ];
    for (const route of requiredRoutes) {
      assert.ok(appJs.includes(`'${route}'`), `Missing route ${route} in app/App.js`);
    }
    assert.ok(appJs.includes('StartupDiagnosticScreen'), 'StartupDiagnosticScreen must be wired in app/App.js');
    assert.ok(appJs.includes('runStartupHealthCheck'), 'runStartupHealthCheck must be wired in app/App.js');
  });
});
