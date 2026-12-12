import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const run = (cmd, label) => {
  console.log(`\n==> ${label}`);
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
};

// 1. Parse critical mobile & admin files with @babel/parser
console.log('==> Checking JSX/ESM syntax across mobile & admin entrypoints');
const parser = require(path.join(ROOT, 'app/node_modules/@babel/parser'));
const filesToParse = [
  'app/App.js',
  'app/src/context/AppContext.js',
  'app/src/features/home/HomeScreen.js',
  'app/src/features/search/SearchScreen.js',
  'app/src/features/cart/CartScreen.js',
  'app/src/components/common/ProgressiveProductImage.js',
  'app/src/components/common/StartupDiagnosticScreen.js',
  'app/src/utils/networkOptimizer.js',
  'app/src/utils/imageUtils.js',
  'admin/src/App.jsx',
  'admin/src/context/AdminContext.jsx',
  'admin/src/services/recycleBinService.js',
  'admin/src/components/governance/RestoreDataPage.jsx',
];
for (const rel of filesToParse) {
  const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  parser.parse(src, { sourceType: 'module', plugins: ['jsx'] });
  console.log(`  OK: ${rel}`);
}

// 2. Run mobile unit & integration tests
run('npm --prefix app test', 'Running mobile unit & integration suites');

// 3. Run enterprise & performance offline benchmarks (skip live-network tests if OFFLINE_CI=1)
if (process.env.OFFLINE_CI === '1') {
  run('node --test tests/test_enterprise_mobile_priorities.mjs tests/test_recycle_bin.mjs', 'Running enterprise & recycle bin tests');
} else {
  run(
    'node --test tests/test_enterprise_mobile_priorities.mjs tests/test_performance_targets.mjs tests/load_stress_test.mjs tests/test_recycle_bin.mjs',
    'Running enterprise, performance, load/stress, and recycle bin suites'
  );
}

// 4. Build Admin Panel production bundle
run('npm --prefix admin run build', 'Building Salbeau Admin Panel (Vite)');

console.log('\nALL VALIDATION CHECKS PASSED.');
