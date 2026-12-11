/**
 * Adaptive Network Optimizer for SALBEAU
 * Automatically adapts image quality, batch sizes, prefetch limits, query timeouts,
 * and background recovery across 2G, 3G, 4G, 5G, Wi-Fi, and Offline states.
 */

export const NETWORK_TIERS = Object.freeze({
  OFFLINE: 'offline',
  SLOW_2G: '2g',
  CELL_3G: '3g',
  CELL_4G: '4g',
  FAST_5G_WIFI: '5g_wifi',
});

export const NETWORK_PROFILES = Object.freeze({
  [NETWORK_TIERS.OFFLINE]: {
    tier: NETWORK_TIERS.OFFLINE,
    imageVariant: 'thumbnail',
    imageWidth: 220,
    bannerVariant: 'thumbnail',
    bannerWidth: 480,
    prefetchLimit: 0,
    batchSize: 0,
    timeoutMs: 3000,
    allowBackgroundPrefetch: false,
  },
  [NETWORK_TIERS.SLOW_2G]: {
    tier: NETWORK_TIERS.SLOW_2G,
    imageVariant: 'thumbnail',
    imageWidth: 220,
    bannerVariant: 'small',
    bannerWidth: 640,
    prefetchLimit: 12,
    batchSize: 15,
    timeoutMs: 25000,
    allowBackgroundPrefetch: false,
  },
  [NETWORK_TIERS.CELL_3G]: {
    tier: NETWORK_TIERS.CELL_3G,
    imageVariant: 'small',
    imageWidth: 320,
    bannerVariant: 'medium',
    bannerWidth: 800,
    prefetchLimit: 30,
    batchSize: 25,
    timeoutMs: 18000,
    allowBackgroundPrefetch: true,
  },
  [NETWORK_TIERS.CELL_4G]: {
    tier: NETWORK_TIERS.CELL_4G,
    imageVariant: 'small',
    imageWidth: 400,
    bannerVariant: 'large',
    bannerWidth: 1080,
    prefetchLimit: 80,
    batchSize: 30,
    timeoutMs: 12000,
    allowBackgroundPrefetch: true,
  },
  [NETWORK_TIERS.FAST_5G_WIFI]: {
    tier: NETWORK_TIERS.FAST_5G_WIFI,
    imageVariant: 'medium',
    imageWidth: 500,
    bannerVariant: 'large',
    bannerWidth: 1280,
    prefetchLimit: 200,
    batchSize: 50,
    timeoutMs: 10000,
    allowBackgroundPrefetch: true,
  },
});

export function classifyNetworkTier({ isOnline = true, rttMs = null, effectiveType = '' } = {}) {
  if (!isOnline) return NETWORK_TIERS.OFFLINE;
  const eff = String(effectiveType || '').toLowerCase().trim();
  if (eff === 'slow-2g' || eff === '2g') return NETWORK_TIERS.SLOW_2G;
  if (eff === '3g') return NETWORK_TIERS.CELL_3G;

  if (typeof rttMs === 'number' && Number.isFinite(rttMs) && rttMs >= 0) {
    if (rttMs >= 1400) return NETWORK_TIERS.SLOW_2G;
    if (rttMs >= 500) return NETWORK_TIERS.CELL_3G;
    if (rttMs >= 150) return NETWORK_TIERS.CELL_4G;
    return NETWORK_TIERS.FAST_5G_WIFI;
  }

  if (eff === '4g') return NETWORK_TIERS.CELL_4G;
  return NETWORK_TIERS.CELL_4G;
}

let currentTier = NETWORK_TIERS.CELL_4G;
let lastRttMs = null;
const tierListeners = new Set();
const recoveryListeners = new Set();

export function getActiveNetworkTier() {
  return currentTier;
}

export function getActiveNetworkProfile() {
  return NETWORK_PROFILES[currentTier] || NETWORK_PROFILES[NETWORK_TIERS.CELL_4G];
}

export function getLastMeasuredRttMs() {
  return lastRttMs;
}

export function updateNetworkFromProbe({ ok = true, rttMs = null, effectiveType = '' } = {}) {
  const prevTier = currentTier;
  if (typeof rttMs === 'number' && Number.isFinite(rttMs)) {
    lastRttMs = rttMs;
  }
  const detectedEffective =
    effectiveType ||
    (typeof navigator !== 'undefined' && navigator?.connection?.effectiveType) ||
    '';

  const nextTier = classifyNetworkTier({
    isOnline: Boolean(ok),
    rttMs,
    effectiveType: detectedEffective,
  });

  currentTier = nextTier;

  if (prevTier !== nextTier) {
    const profile = getActiveNetworkProfile();
    for (const cb of tierListeners) {
      try { cb(nextTier, profile, prevTier); } catch (_) {}
    }
    if (prevTier === NETWORK_TIERS.OFFLINE && nextTier !== NETWORK_TIERS.OFFLINE) {
      for (const cb of recoveryListeners) {
        try { cb(nextTier, profile); } catch (_) {}
      }
    }
  }

  return getActiveNetworkProfile();
}

export function subscribeNetworkProfile(listener) {
  if (typeof listener !== 'function') return () => {};
  tierListeners.add(listener);
  return () => tierListeners.delete(listener);
}

export function onNetworkRecovered(listener) {
  if (typeof listener !== 'function') return () => {};
  recoveryListeners.add(listener);
  return () => recoveryListeners.delete(listener);
}

export default {
  NETWORK_TIERS,
  NETWORK_PROFILES,
  classifyNetworkTier,
  getActiveNetworkTier,
  getActiveNetworkProfile,
  getLastMeasuredRttMs,
  updateNetworkFromProbe,
  subscribeNetworkProfile,
  onNetworkRecovered,
};
