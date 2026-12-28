import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Modal, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../config/supabase';
import { API_BASE_URL, IS_POSTGRES_API_MODE } from '../../config/api';
import { updateNetworkFromProbe } from '../../utils/networkOptimizer';

/**
 * Centered Offline Popup Modal for Mobile & Web
 * - Never renders a top-of-header bar.
 * - Probes PostgreSQL Next.js /api/health when IS_POSTGRES_API_MODE is active.
 * - Displays a centered "You are offline" popup with an X close button.
 */
export const NetworkStatusBanner = () => {
  const [networkStatus, setNetworkStatus] = useState('online'); // 'online' | 'offline'
  const [dismissed, setDismissed] = useState(false);
  const failStreakRef = useRef(0);

  const markOnline = (rttMs = null) => {
    failStreakRef.current = 0;
    setDismissed(false);
    updateNetworkFromProbe({ ok: true, rttMs });
    setNetworkStatus('online');
  };

  const probeConnection = async () => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false) {
      setNetworkStatus('offline');
      updateNetworkFromProbe({ ok: false });
      return;
    }

    const startTime = Date.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const probeUrl = IS_POSTGRES_API_MODE
        ? `${API_BASE_URL}/api/health?_t=${startTime}`
        : `${SUPABASE_URL}/auth/v1/health?_t=${startTime}`;
      const probeOpts = IS_POSTGRES_API_MODE
        ? { method: 'GET', cache: 'no-store', signal: controller.signal }
        : { method: 'GET', headers: { apikey: SUPABASE_ANON_KEY }, cache: 'no-store', signal: controller.signal };

      await fetch(probeUrl, probeOpts);
      clearTimeout(timeoutId);
      markOnline(Date.now() - startTime);
    } catch (err) {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false) {
        setNetworkStatus('offline');
        updateNetworkFromProbe({ ok: false });
        return;
      }
      if (err?.name !== 'AbortError') {
        failStreakRef.current += 1;
        if (failStreakRef.current >= 3) {
          setNetworkStatus('offline');
          updateNetworkFromProbe({ ok: false });
        }
      }
    }
  };

  useEffect(() => {
    probeConnection();
    const interval = setInterval(probeConnection, 30000);

    let onWebOnline = null;
    let onWebOffline = null;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      onWebOnline = () => markOnline();
      onWebOffline = () => {
        setDismissed(false);
        setNetworkStatus('offline');
      };
      window.addEventListener('online', onWebOnline);
      window.addEventListener('offline', onWebOffline);
    }

    return () => {
      clearInterval(interval);
      if (Platform.OS === 'web' && typeof window !== 'undefined' && onWebOnline && onWebOffline) {
        window.removeEventListener('online', onWebOnline);
        window.removeEventListener('offline', onWebOffline);
      }
    };
  }, []);

  if (networkStatus !== 'offline' || dismissed) {
    return null;
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={() => setDismissed(true)}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.45)',
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 24,
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 340,
            backgroundColor: '#FFFFFF',
            borderRadius: 20,
            padding: 22,
            alignItems: 'center',
            position: 'relative',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: 0.2,
            shadowRadius: 16,
            elevation: 8,
          }}
        >
          <TouchableOpacity
            onPress={() => setDismissed(true)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={{
              position: 'absolute',
              top: 12,
              right: 12,
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: '#F3F4F6',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            accessibilityLabel="Close offline popup"
          >
            <Ionicons name="close" size={18} color="#374151" />
          </TouchableOpacity>

          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              backgroundColor: '#FFF1F2',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 12,
            }}
          >
            <Ionicons name="cloud-offline-outline" size={26} color="#E11D48" />
          </View>

          <Text style={{ fontSize: 16, fontWeight: '800', color: '#111827', textAlign: 'center' }}>
            You are offline
          </Text>
          <Text style={{ fontSize: 12, color: '#6B7280', textAlign: 'center', marginTop: 6, lineHeight: 18 }}>
            Please check your internet connection and try again.
          </Text>

          <TouchableOpacity
            onPress={() => {
              setDismissed(false);
              probeConnection();
            }}
            activeOpacity={0.8}
            style={{
              marginTop: 16,
              backgroundColor: '#D81B60',
              paddingVertical: 10,
              paddingHorizontal: 22,
              borderRadius: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Ionicons name="refresh-outline" size={15} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>Retry</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};
