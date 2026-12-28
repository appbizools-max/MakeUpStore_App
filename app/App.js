import React, { useRef, useEffect, useState } from 'react';
import { SafeAreaView, View, Text, TextInput, Image, TouchableOpacity, Pressable, StatusBar, BackHandler, ToastAndroid, Platform, InteractionManager, Keyboard, KeyboardAvoidingView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  useFonts,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold
} from '@expo-google-fonts/manrope';
import { GreatVibes_400Regular } from '@expo-google-fonts/great-vibes';
import { AppProvider, useApp } from './src/context/AppContext';
import { ErrorBoundary } from './src/components/common/ErrorBoundary';
import { SplashScreen } from './src/features/splash/SplashScreen';
import { HomeScreen } from './src/features/home/HomeScreen';
import { MobileLoginScreen } from './src/features/auth/MobileLoginScreen';
import { FloatingCenterTabBar } from './src/components/navigation/FloatingCenterTabBar';
import { FloatingViewCartBar } from './src/components/navigation/FloatingViewCartBar';
import { NetworkStatusBanner } from './src/components/common/NetworkStatusBanner';

// Defer evaluation of secondary screens until first navigation for instant Nykaa-style cold start
const lazyScreen = (loader, exportName) => {
  let Cached = null;
  return function DeferredScreen(props) {
    if (!Cached) {
      const mod = loader();
      Cached = mod[exportName] || mod.default;
    }
    const Comp = Cached;
    return <Comp {...props} />;
  };
};

const RoleSelectionScreen = lazyScreen(() => require('./src/features/auth/RoleSelectionScreen'), 'RoleSelectionScreen');
const OtpScreen = lazyScreen(() => require('./src/features/auth/OtpScreen'), 'OtpScreen');
const CompleteProfileScreen = lazyScreen(() => require('./src/features/auth/CompleteProfileScreen'), 'CompleteProfileScreen');
const B2BRegistrationForm = lazyScreen(() => require('./src/features/auth/B2BRegistrationForm'), 'B2BRegistrationForm');
const CategoryScreen = lazyScreen(() => require('./src/features/category/CategoryScreen'), 'CategoryScreen');
const ProductDetailScreen = lazyScreen(() => require('./src/features/product/ProductDetailScreen'), 'ProductDetailScreen');
const CartScreen = lazyScreen(() => require('./src/features/cart/CartScreen'), 'CartScreen');
const PlaceOrderScreen = lazyScreen(() => require('./src/features/cart/PlaceOrderScreen'), 'PlaceOrderScreen');
const OrderHistoryScreen = lazyScreen(() => require('./src/features/orders/OrderHistoryScreen'), 'OrderHistoryScreen');
const OrderDetailsScreen = lazyScreen(() => require('./src/features/orders/OrderDetailsScreen'), 'OrderDetailsScreen');
const ProfileScreen = lazyScreen(() => require('./src/features/profile/ProfileScreen'), 'ProfileScreen');
const SearchScreen = lazyScreen(() => require('./src/features/search/SearchScreen'), 'SearchScreen');
const WishlistScreen = lazyScreen(() => require('./src/features/wishlist/WishlistScreen'), 'WishlistScreen');
const B2BVerificationScreen = lazyScreen(() => require('./src/features/auth/B2BVerificationScreen'), 'B2BVerificationScreen');
const VerificationStatusScreen = lazyScreen(() => require('./src/features/auth/VerificationStatusScreen'), 'VerificationStatusScreen');
const SelectShadeBottomSheet = lazyScreen(() => require('./src/components/SelectShadeBottomSheet'), 'SelectShadeBottomSheet');
const StaffLoginScreen = lazyScreen(() => require('./src/features/staff/StaffLoginScreen'), 'StaffLoginScreen');
const DeliveryPartnerDashboard = lazyScreen(() => require('./src/features/staff/DeliveryPartnerDashboard'), 'DeliveryPartnerDashboard');
const CustomerUpiPaymentStatusScreen = lazyScreen(() => require('./src/features/cart/CustomerUpiPaymentStatusScreen'), 'CustomerUpiPaymentStatusScreen');
const BogoOffersScreen = lazyScreen(() => require('./src/features/offers/BogoOffersScreen'), 'BogoOffersScreen');
const StartupDiagnosticScreen = lazyScreen(() => require('./src/components/common/StartupDiagnosticScreen'), 'StartupDiagnosticScreen');
import { runStartupHealthCheck } from './src/utils/startupHealthCheck';
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from './src/config/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requestFCMToken } from './src/utils/fcmService';
import { triggerLightHaptic } from './src/utils/haptics';


// Apply Manrope font globally � must be after imports, before component definitions
const defaultFont = Platform.select({
  ios: 'Manrope-Regular',
  android: 'Manrope-Regular',
  default: 'Manrope, sans-serif',
});
try {
  if (Text.defaultProps == null) Text.defaultProps = {};
  Text.defaultProps.style = [{ fontFamily: defaultFont }, Text.defaultProps.style];
  if (TextInput.defaultProps == null) TextInput.defaultProps = {};
  TextInput.defaultProps.style = [{ fontFamily: defaultFont }, TextInput.defaultProps.style];
  if (Image.defaultProps == null) Image.defaultProps = {};
  Image.defaultProps.fadeDuration = 0;
  if (typeof TouchableOpacity?.render === 'function' && !TouchableOpacity.__salbeauHapticPatched) {
    const origRender = TouchableOpacity.render;
    TouchableOpacity.render = function (props, ref) {
      if (props && typeof props.onPress === 'function' && !props.disabled) {
        const origOnPress = props.onPress;
        return origRender.call(
          this,
          {
            ...props,
            onPress: (...args) => {
              triggerLightHaptic();
              return origOnPress(...args);
            }
          },
          ref
        );
      }
      return origRender.call(this, props, ref);
    };
    TouchableOpacity.__salbeauHapticPatched = true;
  }
  if (typeof Pressable?.render === 'function' && !Pressable.__salbeauHapticPatched) {
    const origPressableRender = Pressable.render;
    Pressable.render = function (props, ref) {
      if (props && typeof props.onPress === 'function' && !props.disabled) {
        const origOnPress = props.onPress;
        return origPressableRender.call(
          this,
          {
            ...props,
            onPress: (...args) => {
              triggerLightHaptic();
              return origOnPress(...args);
            }
          },
          ref
        );
      }
      return origPressableRender.call(this, props, ref);
    };
    Pressable.__salbeauHapticPatched = true;
  }
} catch (_) { }

const MainShell = () => {
  const [fontsLoaded] = useFonts({
    'Manrope': Manrope_400Regular,
    'Manrope-Regular': Manrope_400Regular,
    'Manrope-Medium': Manrope_500Medium,
    'Manrope-SemiBold': Manrope_600SemiBold,
    'Manrope-Bold': Manrope_700Bold,
    'GreatVibes': GreatVibes_400Regular,
    'GreatVibes_400Regular': GreatVibes_400Regular,
    GreatVibes_400Regular,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
  });

  const {
    currentScreen,
    setCurrentScreen,
    orders = [],
    userProfile,
    isRestoringSession,
    setSelectedOrderIdForDetails,
    navigationHistory = [],
    goBack,
  } = useApp();
  const [fontTimeoutPassed, setFontTimeoutPassed] = useState(false);
  const [startupHealth, setStartupHealth] = useState({ status: 'checking', result: null, bypassedOffline: false });

  const executeStartupCheck = async () => {
    setStartupHealth(prev => ({ ...prev, status: 'checking' }));
    const res = await runStartupHealthCheck({
      supabaseUrl: SUPABASE_URL,
      supabaseAnonKey: SUPABASE_ANON_KEY,
      supabaseClient: supabase,
      storage: AsyncStorage,
      retries: 1,
      timeoutMs: 15000
    });
    setStartupHealth({
      status: res.canStart || res.networkUnavailable ? 'ready' : 'blocked',
      result: res,
      bypassedOffline: Boolean(!res.canStart && res.networkUnavailable)
    });
  };

  useEffect(() => {
    const t = setTimeout(() => setFontTimeoutPassed(true), 120);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      executeStartupCheck().catch(() => {
        setStartupHealth({ status: 'ready', result: null, bypassedOffline: false });
      });
    }, 3000);
    return () => clearTimeout(timer);
  }, []);

  const lastBackPressTimeRef = useRef(0);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setIsKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    const handle = InteractionManager.runAfterInteractions(() => {
      requestFCMToken().catch(() => { });
    });
    return () => handle?.cancel?.();
  }, []);

  useEffect(() => {
    const onBackPress = () => {
      if (currentScreen === 'splash') return false;

      if (isKeyboardVisible) {
        Keyboard.dismiss();
        return true;
      }

      // Root screen double-tap exit check
      const isCustomerLoggedIn = Boolean(userProfile?.phone && (userProfile?.isProfileComplete || userProfile?.name));
      const isRootScreen =
        currentScreen === 'home' ||
        currentScreen === 'login' ||
        currentScreen === 'delivery_dashboard';

      if (isRootScreen) {
        const now = Date.now();
        if (now - lastBackPressTimeRef.current < 2000) {
          BackHandler.exitApp();
          return true;
        }
        lastBackPressTimeRef.current = now;
        if (Platform.OS === 'android') {
          const msg = currentScreen === 'delivery_dashboard'
            ? 'Press back again to exit delivery app'
            : 'Press back again to exit';
          ToastAndroid.show(msg, ToastAndroid.SHORT);
        }
        return true;
      }

      // If navigation history has a stack of screens, cleanly pop to previous screen!
      if (navigationHistory && navigationHistory.length > 1) {
        if (typeof goBack === 'function') {
          goBack();
          return true;
        }
      }

      // Fallback transitions for onboarding flows
      if (currentScreen === 'complete_profile' || currentScreen === 'b2b_registration') {
        setCurrentScreen('onboarding');
        return true;
      }
      if (currentScreen === 'onboarding' || currentScreen === 'otp' || currentScreen === 'staff_login') {
        setCurrentScreen('login');
        return true;
      }
      if (currentScreen === 'b2b_verification' || currentScreen === 'verification_status') {
        setCurrentScreen('home');
        return true;
      }
      if (isCustomerLoggedIn) {
        setCurrentScreen('home');
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [currentScreen, isKeyboardVisible, userProfile?.phone, userProfile?.isProfileComplete, userProfile?.name, navigationHistory, goBack, setCurrentScreen]);

  // Persistent Tab Navigation: Keep visited primary tab screens alive in memory
  // This eliminates the 400-800ms unmount/remount freeze, making tab switching 0ms instantaneous.
  const TAB_SCREENS = ['home', 'category', 'search', 'wishlist', 'orders', 'profile'];
  const [visitedTabs, setVisitedTabs] = useState(() => new Set(['home']));

  useEffect(() => {
    if (TAB_SCREENS.includes(currentScreen)) {
      setVisitedTabs(prev => {
        if (prev.has(currentScreen)) return prev;
        const next = new Set(prev);
        next.add(currentScreen);
        return next;
      });
    }
  }, [currentScreen]);

  // Pre-warm Category immediately after idle, and stagger remaining tabs so Home stays 60fps on launch
  useEffect(() => {
    if (isRestoringSession) return;
    const allTabs = ['category', 'search', 'wishlist', 'orders', 'profile'];
    const missing = allTabs.filter(t => !visitedTabs.has(t));
    if (missing.length === 0) return;

    let cancelled = false;
    let timerId = null;
    const handle = InteractionManager.runAfterInteractions(() => {
      if (cancelled) return;
      if (!visitedTabs.has('category')) {
        setVisitedTabs(prev => {
          if (prev.has('category')) return prev;
          const next = new Set(prev);
          next.add('category');
          return next;
        });
      }
      timerId = setTimeout(() => {
        if (cancelled) return;
        setVisitedTabs(prev => {
          const next = new Set(prev);
          let changed = false;
          for (const t of allTabs) {
            if (!next.has(t)) {
              next.add(t);
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }, 600);
    });
    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
      handle?.cancel?.();
    };
  }, [isRestoringSession, visitedTabs]);

  const isTabScreen = TAB_SCREENS.includes(currentScreen);

  // 2. Persistent Primary Tab Screens (Lazy mounted on first visit, kept alive for 0ms transitions)
  const renderPersistentTabs = () => (
    <View style={{ flex: 1 }} pointerEvents="box-none">
      {visitedTabs.has('home') && (
        <View style={{ flex: 1, display: currentScreen === 'home' ? 'flex' : 'none' }}>
          <ErrorBoundary onGoHome={() => setCurrentScreen('home')} onReset={() => setCurrentScreen('home')}>
            <HomeScreen />
          </ErrorBoundary>
        </View>
      )}
      {visitedTabs.has('category') && (
        <View style={{ flex: 1, display: currentScreen === 'category' ? 'flex' : 'none' }}>
          <ErrorBoundary onGoHome={() => setCurrentScreen('home')} onReset={() => setCurrentScreen('home')}>
            <CategoryScreen />
          </ErrorBoundary>
        </View>
      )}
      {visitedTabs.has('search') && (
        <View style={{ flex: 1, display: currentScreen === 'search' ? 'flex' : 'none' }}>
          <ErrorBoundary onGoHome={() => setCurrentScreen('home')} onReset={() => setCurrentScreen('home')}>
            <SearchScreen />
          </ErrorBoundary>
        </View>
      )}
      {visitedTabs.has('wishlist') && (
        <View style={{ flex: 1, display: currentScreen === 'wishlist' ? 'flex' : 'none' }}>
          <ErrorBoundary onGoHome={() => setCurrentScreen('home')} onReset={() => setCurrentScreen('home')}>
            <WishlistScreen />
          </ErrorBoundary>
        </View>
      )}
      {visitedTabs.has('orders') && (
        <View style={{ flex: 1, display: currentScreen === 'orders' ? 'flex' : 'none' }}>
          <ErrorBoundary onGoHome={() => setCurrentScreen('home')} onReset={() => setCurrentScreen('home')}>
            <OrderHistoryScreen />
          </ErrorBoundary>
        </View>
      )}
      {visitedTabs.has('profile') && (
        <View style={{ flex: 1, display: currentScreen === 'profile' ? 'flex' : 'none' }}>
          <ErrorBoundary onGoHome={() => setCurrentScreen('home')} onReset={() => setCurrentScreen('home')}>
            <ProfileScreen />
          </ErrorBoundary>
        </View>
      )}
    </View>
  );

  const renderScreen = () => {
    if (isRestoringSession) {
      return <SplashScreen />;
    }

    const isPersistentTab = TAB_SCREENS.includes(currentScreen);
    let screenComponent = null;
    if (!isPersistentTab) {
      switch (currentScreen) {
        case 'splash': screenComponent = <SplashScreen />; break;
        case 'onboarding': screenComponent = <RoleSelectionScreen />; break;
        case 'login': screenComponent = <MobileLoginScreen />; break;
        case 'otp': screenComponent = <OtpScreen />; break;
        case 'complete_profile': screenComponent = <CompleteProfileScreen />; break;
        case 'b2b_registration': screenComponent = <B2BRegistrationForm />; break;
        case 'b2b_verification': screenComponent = <B2BVerificationScreen />; break;
        case 'verification_status': screenComponent = <VerificationStatusScreen />; break;
        case 'product':
        case 'product_detail': screenComponent = <ProductDetailScreen />; break;
        case 'cart': screenComponent = <CartScreen />; break;
        case 'checkout': screenComponent = <PlaceOrderScreen />; break;
        case 'order_details': screenComponent = <OrderDetailsScreen />; break;
        case 'staff_login': screenComponent = <StaffLoginScreen />; break;
        case 'delivery_dashboard': screenComponent = <DeliveryPartnerDashboard />; break;
        case 'upi_payment_status': screenComponent = <CustomerUpiPaymentStatusScreen />; break;
        case 'bogo_offers': screenComponent = <BogoOffersScreen />; break;
        default: break;
      }
    }

    const keepTabsMounted =
      isPersistentTab ||
      ['product', 'product_detail', 'cart', 'checkout', 'order_details', 'bogo_offers', 'upi_payment_status', 'b2b_verification', 'verification_status'].includes(currentScreen);

    return (
      <View style={{ flex: 1 }} pointerEvents="box-none">
        {keepTabsMounted && (
          <View style={{ flex: 1, display: isPersistentTab ? 'flex' : 'none' }} pointerEvents={isPersistentTab ? 'auto' : 'none'}>
            {renderPersistentTabs()}
          </View>
        )}
        {screenComponent && (
          <View style={{ flex: 1 }}>
            <ErrorBoundary onGoHome={() => setCurrentScreen('home')} onReset={() => setCurrentScreen('home')}>
              {screenComponent}
            </ErrorBoundary>
          </View>
        )}
      </View>
    );
  };

  if (!fontsLoaded && !fontTimeoutPassed) {
    return <SplashScreen />;
  }

  if (startupHealth.status === 'blocked' && !startupHealth.bypassedOffline) {
    return (
      <StartupDiagnosticScreen
        healthResult={startupHealth.result}
        isRetrying={startupHealth.status === 'checking'}
        onRetry={executeStartupCheck}
        onContinueOffline={() => setStartupHealth(prev => ({ ...prev, bypassedOffline: true }))}
      />
    );
  }

  const hideBottomNav =
    isRestoringSession ||
    ['splash', 'onboarding', 'login', 'otp', 'complete_profile', 'b2b_registration', 'b2b_verification', 'verification_status', 'checkout', 'confirmation', 'product', 'product_detail', 'staff_login', 'delivery_dashboard', 'upi_payment_status'].includes(currentScreen);

  return (
    <SafeAreaView className="flex-1 bg-white">
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <NetworkStatusBanner />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        pointerEvents="box-none"
      >
        <View style={{ flex: 1 }} pointerEvents="box-none">{renderScreen()}</View>
        <FloatingViewCartBar isKeyboardVisible={isKeyboardVisible} />
      </KeyboardAvoidingView>

      {!hideBottomNav && !isKeyboardVisible && <FloatingCenterTabBar fourthTabMode="orders" />}

      <SelectShadeBottomSheet />
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
