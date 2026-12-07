import React, { useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Modal
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { generateDiagnosticReport } from '../../utils/errorReporter';

export const StartupDiagnosticScreen = ({
  healthResult,
  isRetrying = false,
  onRetry,
  onContinueOffline
}) => {
  const [showReportModal, setShowReportModal] = useState(false);

  const failures = healthResult?.criticalFailures || [];
  const checks = healthResult?.checks || [];
  const isNetworkDown = Boolean(healthResult?.networkUnavailable);
  const reportText = JSON.stringify(generateDiagnosticReport(healthResult), null, 2);

  return (
    <SafeAreaView className="flex-1 bg-white">
      <ScrollView
        contentContainerStyle={{ padding: 24, flexGrow: 1, justifyContent: 'center' }}
        showsVerticalScrollIndicator={false}
      >
        <View className="items-center mb-6">
          <View className="w-16 h-16 rounded-full bg-rose-50 border border-rose-200 items-center justify-center mb-3">
            <Ionicons
              name={isNetworkDown ? 'cloud-offline-outline' : 'shield-outline'}
              size={32}
              color="#D81B60"
            />
          </View>
          <Text className="text-xl font-black text-[#3A2430] text-center">
            {isNetworkDown ? 'Connection Unavailable' : 'Startup Health Check Failed'}
          </Text>
          <Text className="text-xs text-[#8C7078] text-center mt-1.5 leading-relaxed">
            {isNetworkDown
              ? 'Unable to reach Salbeau servers. Please check your internet connection and tap Retry.'
              : 'A critical startup dependency failed validation. Review the diagnostic details below.'}
          </Text>
        </View>

        {/* Critical Failures */}
        <View className="space-y-2.5 mb-5">
          {failures.map((f) => (
            <View
              key={f.id}
              className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200"
            >
              <View className="flex-row items-center justify-between mb-1">
                <Text className="text-xs font-black text-rose-900">{f.name}</Text>
                <View className="bg-rose-600 px-2 py-0.5 rounded-full">
                  <Text className="text-[9.5px] font-black text-white">{f.status}</Text>
                </View>
              </View>
              <Text className="text-[11px] font-semibold text-rose-800">{f.message}</Text>
              <Text className="text-[10px] text-rose-600 mt-1">
                Module: {f.module} • {f.timestamp ? new Date(f.timestamp).toLocaleTimeString() : ''}
              </Text>
            </View>
          ))}
        </View>

        {/* Full Check Summary */}
        <View className="bg-stone-50 border border-stone-200 rounded-2xl p-3.5 mb-6">
          <Text className="text-[11px] font-black uppercase tracking-wider text-stone-500 mb-2">
            Startup Validation Checks ({checks.length})
          </Text>
          {checks.map((c) => (
            <View
              key={c.id}
              className="flex-row items-center justify-between py-1.5 border-b border-stone-200/60"
            >
              <View className="flex-1 mr-2">
                <Text className="text-xs font-bold text-stone-800">{c.name}</Text>
                <Text className="text-[10px] text-stone-500">{c.tier}</Text>
              </View>
              <Text
                className={`text-[10px] font-black ${
                  c.status === 'PASS'
                    ? 'text-emerald-700'
                    : c.status === 'WARNING'
                    ? 'text-amber-700'
                    : 'text-rose-700'
                }`}
              >
                {c.status}
              </Text>
            </View>
          ))}
        </View>

        {/* Actions */}
        <TouchableOpacity
          activeOpacity={0.85}
          disabled={isRetrying}
          onPress={onRetry}
          className="w-full bg-[#D81B60] py-3.5 rounded-full items-center justify-center shadow-md mb-3 flex-row gap-2"
        >
          {isRetrying ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons name="refresh" size={18} color="#FFFFFF" />
          )}
          <Text className="text-white font-black text-sm">
            {isRetrying ? 'Retrying Health Check...' : 'Retry Startup Check'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setShowReportModal(true)}
          className="w-full bg-stone-100 py-3 rounded-full items-center justify-center mb-2"
        >
          <Text className="text-stone-800 font-bold text-xs">
            View Diagnostic Report
          </Text>
        </TouchableOpacity>

        {isNetworkDown && typeof onContinueOffline === 'function' && (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={onContinueOffline}
            className="w-full py-2.5 items-center justify-center"
          >
            <Text className="text-[#D81B60] font-bold text-xs">
              Continue with Cached Offline Data →
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {/* Diagnostic Report Modal */}
      <Modal
        visible={showReportModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowReportModal(false)}
      >
        <View className="flex-1 bg-black/50 justify-end">
          <View className="bg-white rounded-t-3xl p-5 max-h-[80%]">
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-sm font-black text-stone-900">
                Sanitized Diagnostic Report
              </Text>
              <TouchableOpacity
                onPress={() => setShowReportModal(false)}
                className="w-8 h-8 rounded-full bg-stone-100 items-center justify-center"
              >
                <Ionicons name="close" size={18} color="#3A2430" />
              </TouchableOpacity>
            </View>
            <ScrollView className="bg-stone-50 border border-stone-200 rounded-xl p-3 max-h-96">
              <Text className="text-[10px] font-mono text-stone-700">
                {reportText}
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};
