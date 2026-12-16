import React, { useState, useEffect, useMemo, useRef } from 'react';
import { View, Image, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getSafeImageUri, getSafeImageSource, TRANSPARENT_PIXEL } from '../../utils/imageUtils';

// Module-level bounded cache of already-loaded image URIs so cached renders appear instantaneously without fade
const MAX_LOADED_URI_CACHE = 1500;
const loadedUriCache = new Set();

const rememberLoadedUri = (uri) => {
  if (loadedUriCache.size >= MAX_LOADED_URI_CACHE) {
    const oldest = loadedUriCache.values().next().value;
    if (oldest !== undefined) loadedUriCache.delete(oldest);
  }
  loadedUriCache.add(uri);
};

export const ProgressiveProductImage = React.memo(({
  source,
  uri,
  thumbnailUri,
  fallbackUri = '',
  style,
  resizeMode = 'contain',
  placeholderColor = 'transparent',
  fallbackIconSize = 26,
}) => {
  const [retryCount, setRetryCount] = useState(0);
  const [useFallback, setUseFallback] = useState(false);

  const primaryUri = useMemo(() => {
    if (uri) return getSafeImageUri(uri, '');
    if (source && typeof source === 'object' && source.uri) {
      return getSafeImageUri(source.uri, '');
    }
    return '';
  }, [uri, source]);

  const resolvedFallbackUri = useMemo(() => {
    const fb = getSafeImageUri(fallbackUri, '');
    return fb && fb !== primaryUri ? fb : '';
  }, [fallbackUri, primaryUri]);

  const resolvedUri = useFallback && resolvedFallbackUri ? resolvedFallbackUri : primaryUri;

  const resolvedThumbUri = useMemo(() => {
    if (!thumbnailUri) return '';
    const t = getSafeImageUri(thumbnailUri, '');
    return t && t !== resolvedUri ? t : '';
  }, [thumbnailUri, resolvedUri]);

  const isEmptyOrPixel = !resolvedUri || resolvedUri === TRANSPARENT_PIXEL;
  const alreadyLoaded = !isEmptyOrPixel && loadedUriCache.has(resolvedUri);

  const [loaded, setLoaded] = useState(alreadyLoaded);
  const [hasError, setHasError] = useState(false);
  const fadeAnim = useRef(new Animated.Value(alreadyLoaded ? 1 : 0)).current;

  useEffect(() => {
    setHasError(false);
    setRetryCount(0);
    setUseFallback(false);
    if (!isEmptyOrPixel && loadedUriCache.has(resolvedUri)) {
      setLoaded(true);
      fadeAnim.setValue(1);
    } else {
      setLoaded(false);
      fadeAnim.setValue(0);
    }
  }, [primaryUri]);

  useEffect(() => {
    setHasError(false);
    if (!isEmptyOrPixel && loadedUriCache.has(resolvedUri)) {
      setLoaded(true);
      fadeAnim.setValue(1);
    }
  }, [resolvedUri, isEmptyOrPixel, fadeAnim]);

  const retryTimerRef = useRef(null);
  useEffect(() => () => { if (retryTimerRef.current) clearTimeout(retryTimerRef.current); }, []);

  const handleLoadEnd = () => {
    if (!isEmptyOrPixel) {
      rememberLoadedUri(resolvedUri);
    }
    setLoaded(true);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 140,
      useNativeDriver: true,
    }).start();
  };

  const mainSource = useMemo(() => {
    if (source && typeof source === 'number') return source;
    return getSafeImageSource(resolvedUri, '');
  }, [source, resolvedUri]);

  const thumbSource = useMemo(() => {
    if (!resolvedThumbUri) return null;
    return getSafeImageSource(resolvedThumbUri, '');
  }, [resolvedThumbUri]);

  return (
    <View style={[{ position: 'relative', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, style]}>
      {/* Layer 1: Subtle placeholder while image downloads (hidden once loaded) */}
      {(!loaded || isEmptyOrPixel || hasError) && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: placeholderColor,
            borderRadius: 10,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {(isEmptyOrPixel || hasError) && (
            <Ionicons name="sparkles-outline" size={fallbackIconSize} color="#D1D5DB" />
          )}
        </View>
      )}

      {/* Layer 2: Optional low-res thumbnail preview while full image loads */}
      {!loaded && !hasError && thumbSource && (
        <Image
          source={thumbSource}
          style={{ position: 'absolute', width: '100%', height: '100%' }}
          resizeMode={resizeMode}
          blurRadius={2}
        />
      )}

      {/* Layer 3: Full-resolution / resized image with automatic transient error recovery */}
      {!isEmptyOrPixel && !hasError && (
        <Animated.Image
          key={`${resolvedUri}_${retryCount}`}
          source={mainSource}
          style={{ width: '100%', height: '100%', opacity: fadeAnim }}
          resizeMode={resizeMode}
          resizeMethod="resize"
          onLoad={handleLoadEnd}
          onError={() => {
            if (retryCount < 2) {
              const delay = retryCount === 0 ? 350 : 1000;
              retryTimerRef.current = setTimeout(() => {
                setRetryCount(c => c + 1);
              }, delay);
              return;
            }
            if (!useFallback && resolvedFallbackUri) {
              setRetryCount(0);
              setUseFallback(true);
              return;
            }
            setHasError(true);
            setLoaded(true);
          }}
        />
      )}
    </View>
  );
});

export default ProgressiveProductImage;
