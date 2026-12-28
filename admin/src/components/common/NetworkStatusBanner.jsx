import React, { useState, useEffect, useRef } from 'react';
import { WifiOff, AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';

/**
 * Universal Network Status Top Banner for Admin & Staff Panel
 * - Shows red/rose banner when disconnected (offline).
 * - Shows amber banner when slow network detected.
 * - Shows green banner for 3s when connection is restored.
 * - Completely hides when connection is normal (online).
 */
export default function NetworkStatusBanner() {
  const [networkStatus, setNetworkStatus] = useState('online'); // 'online' | 'slow' | 'offline' | 'restored'
  const wasOfflineRef = useRef(false);
  const restoreTimerRef = useRef(null);
  const slowStreakRef = useRef(0);
  const failStreakRef = useRef(0);

  useEffect(() => {
    // 1. Initial check
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setNetworkStatus('offline');
      wasOfflineRef.current = true;
    }

    const markOffline = () => {
      if (restoreTimerRef.current) clearTimeout(restoreTimerRef.current);
      wasOfflineRef.current = true;
      setNetworkStatus('offline');
    };

    const markOnline = () => {
      slowStreakRef.current = 0;
      failStreakRef.current = 0;
      if (wasOfflineRef.current) {
        setNetworkStatus('restored');
        if (restoreTimerRef.current) clearTimeout(restoreTimerRef.current);
        restoreTimerRef.current = setTimeout(() => {
          setNetworkStatus('online');
          wasOfflineRef.current = false;
        }, 3000);
      } else {
        setNetworkStatus('online');
      }
    };

    window.addEventListener('offline', markOffline);
    window.addEventListener('online', markOnline);

    // 2. Periodic lightweight same-origin probe (every 15s) with hysteresis so 3 Mbps+ never false-triggers
    const interval = setInterval(async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        markOffline();
        return;
      }

      const startTime = Date.now();
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);

        let res = await fetch(`/api/health?_ping=${startTime}`, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal
        });
        // Vite standalone dev server has no /api/health endpoint; fall back to HEAD /
        if (res.status === 404) {
          res = await fetch(`/?_ping=${startTime}`, {
            method: 'HEAD',
            cache: 'no-store',
            signal: controller.signal
          });
        }
        clearTimeout(timeoutId);

        const latency = Date.now() - startTime;
        failStreakRef.current = 0;

        // Only flag 'slow' if 3 consecutive probes exceed 6000ms (works smoothly on 3 Mbps+)
        if ((res.status >= 500 || latency > 6000)) {
          slowStreakRef.current += 1;
          if (slowStreakRef.current >= 3) {
            setNetworkStatus('slow');
          }
        } else {
          markOnline();
        }
      } catch (err) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          markOffline();
          return;
        }
        if (err.name === 'AbortError') {
          slowStreakRef.current += 1;
          if (slowStreakRef.current >= 3) {
            setNetworkStatus('slow');
          }
        } else {
          failStreakRef.current += 1;
          if (failStreakRef.current >= 3) {
            markOffline();
          }
        }
      }
    }, 15000);

    return () => {
      window.removeEventListener('offline', markOffline);
      window.removeEventListener('online', markOnline);
      if (restoreTimerRef.current) clearTimeout(restoreTimerRef.current);
      clearInterval(interval);
    };
  }, []);

  // When connection is normal (online and not recently restored/slow): DO NOT SHOW
  if (networkStatus === 'online') {
    return null;
  }

  return (
    <div
      role="alert"
      className={`w-full z-[9999] px-4 py-2 text-xs font-bold text-white flex items-center justify-between gap-3 shadow-md transition-all duration-300 animate-slide-down ${
        networkStatus === 'offline'
          ? 'bg-gradient-to-r from-rose-600 to-rose-700'
          : networkStatus === 'slow'
          ? 'bg-gradient-to-r from-amber-500 to-amber-600'
          : 'bg-gradient-to-r from-emerald-600 to-emerald-700'
      }`}
    >
      <div className="flex items-center gap-2.5 mx-auto">
        {networkStatus === 'offline' && (
          <>
            <div className="w-2 h-2 rounded-full bg-white animate-ping shrink-0" />
            <WifiOff size={15} className="shrink-0" />
            <span>You are offline. Please check your internet connection.</span>
          </>
        )}

        {networkStatus === 'slow' && (
          <>
            <AlertTriangle size={15} className="shrink-0 animate-bounce" />
            <span>Slow network detected. Store metrics and live orders may take longer to sync.</span>
          </>
        )}

        {networkStatus === 'restored' && (
          <>
            <CheckCircle2 size={15} className="shrink-0" />
            <span>Back online! Connection restored.</span>
          </>
        )}
      </div>

      {networkStatus === 'offline' && (
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="shrink-0 px-2.5 py-1 bg-white/20 hover:bg-white/30 rounded-lg text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors"
          title="Retry connection"
        >
          <RefreshCw size={11} />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}
