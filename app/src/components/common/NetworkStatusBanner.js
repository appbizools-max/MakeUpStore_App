import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Animated, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../config/supabase';
import { updateNetworkFromProbe } from '../../utils/networkOptimizer';

/**
 * Universal Network Status Top Banner for Mobile & Web
 * - Works reliably even on 3 Mbps connections without false positives.
 * - Probes Supabase health endpoint (CORS-safe) with 3-strike hysteresis before showing Slow/Offline.
 */
export const NetworkStatusBanner = () => {
  const [networkStatus, setNetworkStatus] = useState('online'); // 'online' | 'slow' | 'offline' | 'restored'
  const wasOfflineRef = useRef(false);
  const restoreTimerRef = useRef(null);
  const slowStreakRef = useRef(0);
  const failStreakRef = useRef(0);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const markOnline = (rttMs = null) => {
    slowStreakRef.current = 0;
    failStreakRef.current = 0;
    updateNetworkFromProbe({ ok: true, rttMs });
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

  const probeConnection = async () => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false) {
      wasOfflineRef.current = true;
      setNetworkStatus('offline');
      updateNetworkFromProbe({ ok: false });
      return;
    }

    const startTime = Date.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const probeUrl = `${SUPABASE_URL}/auth/v1/health?_t=${startTime}`;
      const probeOpts = {
        method: 'GET',
        headers: { apikey: SUPABASE_ANON_KEY },
        cache: 'no-store',
        signal: controller.signal
      };

      await fetch(probeUrl, probeOpts);
      clearTimeout(timeoutId);
      const rttMs = Date.now() - startTime;
      markOnline(rttMs);
    } catch (err) {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false) {
        wasOfflineRef.current = true;
        setNetworkStatus('offline');
        updateNetworkFromProbe({ ok: false });
        return;
      }
      if (err?.name !== 'AbortError') {
        failStreakRef.current += 1;
        if (failStreakRef.current >= 3) {
          wasOfflineRef.current = true;
          setNetworkStatus('offline');
          updateNetworkFromProbe({ ok: false });
        }
      }
    }
  };

  useEffect(() => {
    probeConnection();

    const interval = setInterval(() => {
      probeConnection();
    }, 30000);

    let onWebOnline = null;
    let onWebOffline = null;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      onWebOnline = () => markOnline();
      onWebOffline = () => {
        wasOfflineRef.current = true;
        setNetworkStatus('offline');
      };
      window.addEventListener('online', onWebOnline);
      window.addEventListener('offline', onWebOffline);
    }

    return () => {
      clearInterval(interval);
      if (restoreTimerRef.current) clearTimeout(restoreTimerRef.current);
      if (Platform.OS === 'web' && typeof window !== 'undefined' && onWebOnline && onWebOffline) {
        window.removeEventListener('online', onWebOnline);
        window.removeEventListener('offline', onWebOffline);
      }
    };
  }, []);

  // Smooth slide and fade animation when status changes
  useEffect(() => {
    if (networkStatus !== 'online') {
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true
      }).start();
    } else {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true
      }).start();
    }
  }, [networkStatus]);

  // When connection is normal (or never show 'slow'), don't show anything
  if (networkStatus === 'online' || networkStatus === 'slow') {
    return null;
  }

  const isOffline = networkStatus === 'offline';
  const bgColor = isOffline ? '#E11D48' : '#059669';

  return (
    <Animated.View
      style={{
        backgroundColor: bgColor,
        opacity: fadeAnim,
        transform: [
          {
            translateY: fadeAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [-10, 0]
            })
          }
        ],
        paddingVertical: 7,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        zIndex: 9999,
        elevation: 5,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 3
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
        <Ionicons
          name={isOffline ? 'cloud-offline-outline' : 'checkmark-circle-outline'}
          size={16}
          color="#FFFFFF"
          style={{ marginRight: 6 }}
        />
        <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700', flexShrink: 1 }}>
          {isOffline
            ? 'You are offline. Please check your internet.'
            : 'Back online! Connection restored.'}
        </Text>
      </View>

      {isOffline && (
        <TouchableOpacity
          onPress={probeConnection}
          style={{
            backgroundColor: 'rgba(255,255,255,0.25)',
            paddingVertical: 3,
            paddingHorizontal: 8,
            borderRadius: 6,
            flexDirection: 'row',
            alignItems: 'center'
          }}
          activeOpacity={0.7}
        >
          <Ionicons name="refresh-outline" size={12} color="#FFFFFF" style={{ marginRight: 3 }} />
          <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>Retry</Text>
        </TouchableOpacity>
      )}
    </Animated.View>
  );
};
