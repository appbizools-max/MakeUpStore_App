/**
 * Centralized Error Reporting & Sanitized Diagnostics for Salbeau Mobile App.
 * Never logs or exports passwords, JWTs, OTPs, or PostgreSQL secret keys.
 */

export const ERROR_SEVERITY = Object.freeze({
  CRITICAL: 'CRITICAL',
  HIGH: 'HIGH',
  MEDIUM: 'MEDIUM',
  LOW: 'LOW',
  INFORMATIONAL: 'INFORMATIONAL'
});

const MAX_CAPTURED_ERRORS = 100;
const capturedErrors = [];
let externalErrorSink = null;

export function setExternalErrorSink(sinkFn) {
  externalErrorSink = typeof sinkFn === 'function' ? sinkFn : null;
}

const SENSITIVE_KEY_RE = /(password|passcode|token|jwt|secret|apikey|api_key|authorization|otp|pin)/i;

export function sanitizeEndpoint(rawUrl = '') {
  if (!rawUrl) return '';
  try {
    const str = String(rawUrl);
    const qIdx = str.indexOf('?');
    if (qIdx === -1) return str;
    const base = str.slice(0, qIdx);
    const params = new URLSearchParams(str.slice(qIdx + 1));
    const safeParams = new URLSearchParams();
    for (const [k, v] of params.entries()) {
      safeParams.set(k, SENSITIVE_KEY_RE.test(k) ? '[REDACTED]' : v);
    }
    const qs = safeParams.toString();
    return qs ? `${base}?${qs}` : base;
  } catch {
    return String(rawUrl).split('?')[0];
  }
}

export function sanitizeMessage(msg = '') {
  return String(msg || 'Unknown error')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED_JWT]');
}

export function getDeviceMetadata() {
  try {
    // Dynamically read React Native Platform when available without breaking Node tests
    const os = typeof navigator !== 'undefined' && navigator.product === 'ReactNative'
      ? 'react-native'
      : (typeof process !== 'undefined' ? `node-${process.platform}` : 'web');
    return {
      runtime: os,
      appVersion: '1.0.0'
    };
  } catch {
    return { runtime: 'unknown', appVersion: '1.0.0' };
  }
}

export function captureAppError({
  category = 'RUNTIME',
  severity = ERROR_SEVERITY.MEDIUM,
  message = 'Unexpected application error',
  screen = 'unknown',
  module = 'app',
  functionality = 'general',
  endpoint = '',
  httpStatus = null,
  error = null,
  suggestedResolution = 'Retry the action or check network connectivity.'
} = {}) {
  const isDev = typeof __DEV__ !== 'undefined' ? Boolean(__DEV__) : process.env.NODE_ENV !== 'production';
  const entry = {
    errorId: `ERR_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    category,
    severity,
    message: sanitizeMessage(error?.message || message),
    screen,
    module,
    functionality,
    endpoint: sanitizeEndpoint(endpoint),
    httpStatus: httpStatus ?? error?.status ?? error?.statusCode ?? null,
    timestamp: new Date().toISOString(),
    deviceInfo: getDeviceMetadata(),
    appVersion: '1.0.0',
    stack: isDev && error?.stack ? sanitizeMessage(String(error.stack).slice(0, 600)) : undefined,
    suggestedResolution
  };

  capturedErrors.unshift(entry);
  if (capturedErrors.length > MAX_CAPTURED_ERRORS) {
    capturedErrors.length = MAX_CAPTURED_ERRORS;
  }

  if (isDev && severity === ERROR_SEVERITY.CRITICAL) {
    console.error(`[SalbeauError:${entry.errorId}]`, entry.module, entry.message);
  }

  if (externalErrorSink) {
    try { externalErrorSink(entry); } catch (_) {}
  }

  return entry;
}

export function getCapturedErrors() {
  return [...capturedErrors];
}

export function clearCapturedErrors() {
  capturedErrors.length = 0;
}

export function generateDiagnosticReport(startupReport = null) {
  return {
    generatedAt: new Date().toISOString(),
    appVersion: '1.0.0',
    deviceInfo: getDeviceMetadata(),
    startupHealth: startupReport || null,
    recentErrorsCount: capturedErrors.length,
    recentErrors: capturedErrors.slice(0, 20)
  };
}
