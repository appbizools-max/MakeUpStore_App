import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('1. AppContext setCurrentScreen supports functional updaters to prevent white screen on AppState resume', () => {
  const ctxSrc = fs.readFileSync(path.join(ROOT, 'app/src/context/AppContext.js'), 'utf8');
  assert.equal(
    ctxSrc.includes("typeof newScrOrUpdater === 'function'"),
    true,
    'setCurrentScreen must handle functional updaters from AppState listener'
  );
  assert.equal(
    ctxSrc.includes("typeof newScr !== 'string'"),
    true,
    'setCurrentScreen must guard against non-string screen values'
  );
});

test('2. AppContext persists and restores last opened screen and navigation history with timeout guard', () => {
  const ctxSrc = fs.readFileSync(path.join(ROOT, 'app/src/context/AppContext.js'), 'utf8');
  assert.equal(ctxSrc.includes('salbeau_last_screen'), true, 'Must persist last screen');
  assert.equal(ctxSrc.includes('salbeau_nav_history'), true, 'Must persist navigation history');
  assert.equal(ctxSrc.includes('resolveRestoredCustomerScreen'), true, 'Must restore last screen on relaunch');
  assert.equal(ctxSrc.includes('Promise.race'), true, 'Session restore must have a timeout guard');
});

test('3. App.js renders SplashScreen (never blank white view) while fonts load with fallback timeout', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'app/App.js'), 'utf8');
  assert.equal(appSrc.includes('fontTimeoutPassed'), true, 'Must have font loading fallback timeout');
  assert.equal(appSrc.includes('if (!fontsLoaded && !fontTimeoutPassed)'), true);
  assert.equal(appSrc.includes('return <SplashScreen />;'), true);
});

test('4. ProductListingView uses responsive useWindowDimensions and avoids Android removeClippedSubviews blanking', () => {
  const listingSrc = fs.readFileSync(path.join(ROOT, 'app/src/features/category/ProductListingView.js'), 'utf8');
  assert.equal(listingSrc.includes('useWindowDimensions'), true, 'Must use useWindowDimensions for responsive cardWidth');
  assert.equal(listingSrc.includes("Dimensions.get('window')"), false, 'Must not rely on static Dimensions.get');
  assert.equal(listingSrc.includes("removeClippedSubviews={Platform.OS === 'android'}"), false, 'Must not clip subviews on Android');
});

test('5. CategoryHeader and PurplleProductCard prevent button/text overlap on narrow mobile screens', () => {
  const headerSrc = fs.readFileSync(path.join(ROOT, 'app/src/features/category/components/CategoryHeader.js'), 'utf8');
  assert.equal(headerSrc.includes('flexShrink: 1'), true);
  assert.equal(headerSrc.includes('shrink-0'), true);

  const cardSrc = fs.readFileSync(path.join(ROOT, 'app/src/components/PurplleProductCard.js'), 'utf8');
  assert.equal(cardSrc.includes('flexShrink: 1, minWidth: 0'), true);
  assert.equal(cardSrc.includes('flexShrink: 0'), true);
});
