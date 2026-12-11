import { Platform, Vibration } from 'react-native';

let lastHapticAt = 0;

/**
 * Triggers a crisp, ultra-light haptic vibration on button taps
 * with a short cooldown to prevent double-buzzing.
 */
export const triggerLightHaptic = () => {
  try {
    const now = Date.now();
    if (now - lastHapticAt < 35) return;
    lastHapticAt = now;
    if (Platform.OS === 'web') return;
    Vibration.vibrate(Platform.OS === 'android' ? 20 : 10);
  } catch (_) {
    // Non-fatal on devices/simulators without vibrator
  }
};

export default triggerLightHaptic;
