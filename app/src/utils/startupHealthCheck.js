import { captureAppError, ERROR_SEVERITY } from './errorReporter.js';

export const CHECK_STATUS = Object.freeze({
  PASS: 'PASS',
  WARNING: 'WARNING',
  FAILED: 'FAILED',
  NOT_CONFIGURED: 'NOT_CONFIGURED'
});

export const CHECK_TIER = Object.freeze({
  CRITICAL: 'CRITICAL',
  REQUIRED: 'REQUIRED',
  OPTIONAL: 'OPTIONAL'
});

const withTimeout = async (promiseFactory, timeoutMs = 6000) => {
  let timer = null;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  try {
    return await Promise.race([
      promiseFactory(controller?.signal),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          try { controller?.abort(); } catch (_) {}
          reject(new Error(`Request timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

const isNetworkFailureMessage = (msg = '') =>
  /network request failed|failed to fetch|timed out|timeout|econnrefused|enotfound|offline/i.test(String(msg));

/**
 * Executes layered Startup Health Checks:
 * - CRITICAL: Config/Env, Local Storage, Backend Auth Health, Database Connectivity
 * - REQUIRED: Core Catalog Read
 * - OPTIONAL: Push Notifications / Media Storage (never blocks app startup)
 */
export async function runStartupHealthCheck({
  supabaseUrl,
  supabaseAnonKey,
  supabaseClient,
  storage,
  fetchFn = typeof fetch === 'function' ? fetch : null,
  retries = 1,
  timeoutMs = 6000
} = {}) {
  const checks = [];
  const startedAt = new Date().toISOString();

  const record = (id, name, tier, module, status, message = '', extra = {}) => {
    const item = {
      id,
      name,
      tier,
      module,
      status,
      message,
      timestamp: new Date().toISOString(),
      ...extra
    };
    checks.push(item);
    if (status === CHECK_STATUS.FAILED) {
      captureAppError({
        category: 'STARTUP_HEALTH_CHECK',
        severity: tier === CHECK_TIER.CRITICAL ? ERROR_SEVERITY.CRITICAL : ERROR_SEVERITY.MEDIUM,
        message: `${name}: ${message}`,
        screen: 'startup_health',
        module,
        functionality: id,
        suggestedResolution: tier === CHECK_TIER.CRITICAL
          ? 'Verify internet connection and backend configuration, then tap Retry.'
          : 'Optional feature degraded; core store remains usable.'
      });
    }
    return item;
  };

  // 1. CRITICAL: Application Configuration & Environment
  const hasValidUrl = typeof supabaseUrl === 'string' && /^https:\/\/.+\.supabase\.co/i.test(supabaseUrl.trim());
  const hasValidKey = typeof supabaseAnonKey === 'string' && supabaseAnonKey.trim().length > 20;
  if (hasValidUrl && hasValidKey) {
    record('config_env', 'Application Configuration & Env', CHECK_TIER.CRITICAL, 'config/supabase', CHECK_STATUS.PASS, 'Backend URL and anon key configured');
  } else {
    record('config_env', 'Application Configuration & Env', CHECK_TIER.CRITICAL, 'config/supabase', CHECK_STATUS.FAILED, 'Missing or invalid Supabase URL or API key');
  }

  // 2. CRITICAL: Local Storage Initialization (AsyncStorage)
  if (!storage || typeof storage.setItem !== 'function' || typeof storage.getItem !== 'function') {
    record('local_storage', 'Local Storage Initialization', CHECK_TIER.CRITICAL, 'utils/storage', CHECK_STATUS.FAILED, 'AsyncStorage provider is unavailable');
  } else {
    try {
      const probeKey = '__salbeau_health_probe__';
      await storage.setItem(probeKey, 'ok');
      const val = await storage.getItem(probeKey);
      if (typeof storage.removeItem === 'function') {
        await storage.removeItem(probeKey);
      }
      if (val === 'ok') {
        record('local_storage', 'Local Storage Initialization', CHECK_TIER.CRITICAL, 'utils/storage', CHECK_STATUS.PASS, 'AsyncStorage read/write verified');
      } else {
        record('local_storage', 'Local Storage Initialization', CHECK_TIER.CRITICAL, 'utils/storage', CHECK_STATUS.FAILED, 'AsyncStorage readback mismatch');
      }
    } catch (err) {
      record('local_storage', 'Local Storage Initialization', CHECK_TIER.CRITICAL, 'utils/storage', CHECK_STATUS.FAILED, err?.message || 'AsyncStorage probe failed');
    }
  }

  // Run network checks (3, 4, 5, 6) in parallel so startup is never delayed sequentially
  let networkUnavailable = false;

  const checkAuthHealth = async () => {
    if (!fetchFn || !hasValidUrl) {
      record('auth_health', 'Authentication & API Health', CHECK_TIER.CRITICAL, 'auth/health', CHECK_STATUS.FAILED, 'Network fetch or backend URL unavailable');
      return;
    }
    let lastAuthErr = null;
    let authOk = false;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await withTimeout(
          () => fetchFn(`${supabaseUrl}/auth/v1/health`, {
            method: 'GET',
            headers: { apikey: supabaseAnonKey }
          }),
          timeoutMs
        );
        if (res && (res.ok || res.status === 200)) {
          authOk = true;
          break;
        }
        lastAuthErr = new Error(`Auth health returned HTTP ${res?.status || 'unknown'}`);
      } catch (err) {
        lastAuthErr = err;
      }
    }
    if (authOk) {
      record('auth_health', 'Authentication & API Health', CHECK_TIER.CRITICAL, 'auth/health', CHECK_STATUS.PASS, 'Supabase Auth endpoint reachable');
    } else {
      const msg = lastAuthErr?.message || 'Backend auth health check failed';
      if (isNetworkFailureMessage(msg)) networkUnavailable = true;
      record('auth_health', 'Authentication & API Health', CHECK_TIER.CRITICAL, 'auth/health', CHECK_STATUS.FAILED, msg, { networkUnavailable: isNetworkFailureMessage(msg) });
    }
  };

  const checkDbConnectivity = async () => {
    if (!supabaseClient || typeof supabaseClient.from !== 'function') {
      record('database_connectivity', 'Database Connectivity', CHECK_TIER.CRITICAL, 'database/supabase', CHECK_STATUS.FAILED, 'Supabase client not initialized');
      return;
    }
    let dbOk = false;
    let lastDbErr = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const { error } = await withTimeout(
          () => supabaseClient.from('brands').select('id', { count: 'exact', head: true }),
          timeoutMs
        );
        if (!error) {
          dbOk = true;
          break;
        }
        lastDbErr = error;
      } catch (err) {
        lastDbErr = err;
      }
    }
    if (dbOk) {
      record('database_connectivity', 'Database Connectivity', CHECK_TIER.CRITICAL, 'database/supabase', CHECK_STATUS.PASS, 'Database query succeeded');
    } else {
      const msg = lastDbErr?.message || 'Database connectivity failed';
      if (isNetworkFailureMessage(msg)) networkUnavailable = true;
      record('database_connectivity', 'Database Connectivity', CHECK_TIER.CRITICAL, 'database/supabase', CHECK_STATUS.FAILED, msg, { networkUnavailable: isNetworkFailureMessage(msg) });
    }
  };

  const checkCatalogApi = async () => {
    if (!supabaseClient || typeof supabaseClient.from !== 'function') return;
    try {
      const { error } = await withTimeout(
        () => supabaseClient.from('products').select('id').limit(1),
        Math.min(timeoutMs, 2500)
      );
      if (!error) {
        record('catalog_api', 'Product Catalog API', CHECK_TIER.REQUIRED, 'features/home', CHECK_STATUS.PASS, 'Catalog endpoint responsive');
      } else {
        record('catalog_api', 'Product Catalog API', CHECK_TIER.REQUIRED, 'features/home', CHECK_STATUS.WARNING, error.message || 'Catalog check returned warning');
      }
    } catch (err) {
      record('catalog_api', 'Product Catalog API', CHECK_TIER.REQUIRED, 'features/home', CHECK_STATUS.WARNING, err?.message || 'Catalog check timed out');
    }
  };

  const checkMediaStorage = async () => {
    if (supabaseClient?.storage && typeof supabaseClient.storage.listBuckets === 'function') {
      try {
        const { error } = await withTimeout(() => supabaseClient.storage.listBuckets(), 2500);
        if (!error) {
          record('media_storage', 'Media Storage Service', CHECK_TIER.OPTIONAL, 'utils/imageOptimizer', CHECK_STATUS.PASS, 'Storage service reachable');
        } else {
          record('media_storage', 'Media Storage Service', CHECK_TIER.OPTIONAL, 'utils/imageOptimizer', CHECK_STATUS.WARNING, error.message || 'Storage limited');
        }
      } catch (err) {
        record('media_storage', 'Media Storage Service', CHECK_TIER.OPTIONAL, 'utils/imageOptimizer', CHECK_STATUS.WARNING, err?.message || 'Storage check skipped');
      }
    } else {
      record('media_storage', 'Media Storage Service', CHECK_TIER.OPTIONAL, 'utils/imageOptimizer', CHECK_STATUS.NOT_CONFIGURED, 'Storage check not applicable in current runtime');
    }
  };

  await Promise.all([
    checkAuthHealth(),
    checkDbConnectivity(),
    checkCatalogApi(),
    checkMediaStorage()
  ]);

  const criticalFailures = checks.filter(c => c.tier === CHECK_TIER.CRITICAL && c.status === CHECK_STATUS.FAILED);
  const warnings = checks.filter(c => c.status === CHECK_STATUS.WARNING);

  return {
    startedAt,
    completedAt: new Date().toISOString(),
    canStart: criticalFailures.length === 0,
    networkUnavailable,
    criticalFailures,
    warnings,
    checks
  };
}
