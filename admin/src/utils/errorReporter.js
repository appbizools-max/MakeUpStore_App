/**
 * Centralized structured error reporter for Salbeau Web & Admin Console.
 * Captures module, screen, and failure reason without leaking secrets.
 */

const MAX_ERROR_LOG = 50;
const recentErrors = [];

const sanitizeMessage = (msg) => {
  if (!msg) return 'Unknown error';
  return String(msg)
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]*/g, '[JWT_REDACTED]')
    .replace(/(apikey|api_key|token|password|secret)=([^&\s]+)/gi, '$1=[REDACTED]');
};

export function captureAdminError({
  module = 'unknown',
  screen = 'unknown',
  functionality = 'runtime',
  severity = 'error',
  message = '',
  error = null
} = {}) {
  const entry = {
    id: `WEB_ERR_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    timestamp: new Date().toISOString(),
    module,
    screen,
    functionality,
    severity,
    message: sanitizeMessage(message || error?.message || String(error || 'Unknown error')),
    stack: error?.stack ? sanitizeMessage(error.stack).split('\n').slice(0, 4).join('\n') : null
  };

  recentErrors.unshift(entry);
  if (recentErrors.length > MAX_ERROR_LOG) {
    recentErrors.length = MAX_ERROR_LOG;
  }

  const logMethod = severity === 'warn' ? console.warn : console.error;
  logMethod(`[SalbeauAdmin:${entry.id}] module=${entry.module} screen=${entry.screen} fn=${entry.functionality}: ${entry.message}`);
  return entry;
}

export function getRecentAdminErrors() {
  return [...recentErrors];
}

let globalHandlersInstalled = false;

export function installGlobalAdminErrorHandlers() {
  if (globalHandlersInstalled || typeof window === 'undefined') return;
  globalHandlersInstalled = true;

  window.addEventListener('error', (event) => {
    captureAdminError({
      module: 'window',
      screen: window.location?.hash || window.location?.pathname || 'root',
      functionality: 'global_error',
      severity: 'error',
      message: event?.message || 'Uncaught window error',
      error: event?.error
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    captureAdminError({
      module: 'promise',
      screen: window.location?.hash || window.location?.pathname || 'root',
      functionality: 'unhandled_rejection',
      severity: 'error',
      message: reason?.message || String(reason || 'Unhandled promise rejection'),
      error: reason instanceof Error ? reason : null
    });
  });
}
