import React from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export const StartupDiagnosticScreen = ({
  isRetrying = false,
  onRetry,
}) => {
  return (
    <SafeAreaView className="flex-1 bg-white items-center justify-center px-6">
      <View className="items-center justify-center max-w-xs w-full">
        <View className="w-16 h-16 rounded-full bg-rose-50 border border-rose-200 items-center justify-center mb-4">
          <Ionicons name="cloud-offline-outline" size={32} color="#D81B60" />
        </View>

        <Text className="text-xl font-black text-[#3A2430] text-center">
          Network Issue
        </Text>

        <Text className="text-xs text-[#8C7078] text-center mt-2 mb-6 leading-relaxed">
          Please check your internet connection and try again.
        </Text>

        {typeof onRetry === 'function' && (
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={isRetrying}
            onPress={onRetry}
            className="w-full bg-[#D81B60] py-3.5 rounded-full items-center justify-center shadow-md flex-row gap-2"
          >
            {isRetrying ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="refresh" size={18} color="#FFFFFF" />
            )}
            <Text className="text-white font-black text-sm">
              {isRetrying ? 'Retrying...' : 'Retry'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
};
