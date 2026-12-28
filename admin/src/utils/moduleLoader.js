import React from 'react';

/**
 * Wraps React.lazy with automatic retry on chunk load failure (e.g. after a fresh deployment).
 */
export function lazyWithRetry(componentImportFn) {
  return React.lazy(async () => {
    try {
      return await componentImportFn();
    } catch (firstError) {
      try {
        await new Promise((r) => setTimeout(r, 800));
        return await componentImportFn();
      } catch (error) {
        if (typeof window !== 'undefined' && window.sessionStorage) {
          const key = 'salbeau_chunk_reload_attempted';
          const hasReloaded = window.sessionStorage.getItem(key);
          if (!hasReloaded) {
            window.sessionStorage.setItem(key, '1');
            window.location.reload();
            return { default: () => null };
          }
          window.sessionStorage.removeItem(key);
        }
        throw error;
      }
    }
  });
}

export const PageLoadingFallback = () => null;

/**
 * Silently preloads lazy workspace & modal chunks in the background after initial paint.
 */
export function preloadAdminModules(loaders = []) {
  if (!Array.isArray(loaders) || loaders.length === 0) return () => {};
  let cancelled = false;
  let idx = 0;

  const loadNext = () => {
    if (cancelled || idx >= loaders.length) return;
    const fn = loaders[idx++];
    Promise.resolve()
      .then(fn)
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setTimeout(loadNext, 60);
      });
  };

  const timer = setTimeout(() => {
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(loadNext, { timeout: 1500 });
    } else {
      loadNext();
    }
  }, 350);

  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}
