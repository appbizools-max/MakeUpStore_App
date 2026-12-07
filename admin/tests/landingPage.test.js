import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const adminRoot = path.resolve(import.meta.dirname, '..');
const landingPath = path.join(adminRoot, 'src', 'components', 'public', 'LandingPage.jsx');
const indexHtmlPath = path.join(adminRoot, 'index.html');
const mobileScreensDir = path.join(adminRoot, 'public', 'mobile-screens');

test('Salbeau LandingPage QA Suite', async (t) => {
  const source = fs.readFileSync(landingPath, 'utf8');
  const html = fs.readFileSync(indexHtmlPath, 'utf8');

  await t.test('1. Contains all required sections and navigation anchors', () => {
    for (const id of ['hero', 'about', 'services', 'download', 'why-salbeau', 'brands', 'how-it-works', 'contact']) {
      assert.ok(source.includes(`id="${id}"`), `Missing section #${id}`);
    }
    assert.ok(source.includes('Your Salbeau.'), 'Missing Hero headline');
    assert.ok(source.includes('Beauty Meets'), 'Missing About Us headline');
    assert.ok(source.includes('Beauty Shopping,'), 'Missing Download App headline');
    assert.ok(source.includes('A Better Way to Shop Beauty'), 'Missing Why Choose Salbeau headline');
  });

  await t.test('2. Contains all 6 service categories and zero fake claims', () => {
    for (const svc of ['Makeup', 'Skincare', 'Haircare', 'Fragrance', 'Personal Care', 'Beauty Brands']) {
      assert.ok(source.includes(svc), `Missing service ${svc}`);
    }
    assert.equal(/free returns|guaranteed delivery/i.test(source), false, 'Should not advertise unverified guarantees');
  });

  await t.test('3. Exact cropped landing banners and service assets exist and are referenced', () => {
    const landingDir = path.join(adminRoot, 'public', 'landing');
    const expectedLandingFiles = [
      'hero_showcase.png',
      'about_products.png',
      'download_phones.png',
      'service_makeup.png',
      'service_skincare.png',
      'service_haircare.png',
      'service_fragrance.png',
      'service_personal_care.png',
      'service_brands.png'
    ];
    for (const file of expectedLandingFiles) {
      const fullPath = path.join(landingDir, file);
      assert.ok(fs.existsSync(fullPath), `Missing cropped landing asset: ${file}`);
      assert.ok(source.includes(`/landing/${file}`), `LandingPage must reference /landing/${file}`);
    }
  });

  await t.test('4. Uses Admin CMS landingPage config, dummy contact defaults, and Supabase contact persistence', () => {
    assert.ok(source.includes('useAdmin()'), 'LandingPage must consume dynamic AdminContext data');
    assert.ok(source.includes('generalSettings?.landingPage'), 'LandingPage must read Admin CMS landingPage settings');
    assert.ok(source.includes('support@salbeau.example'), 'LandingPage must use dummy default email until edited in Admin');
    assert.equal(source.includes('80197 94556'), false, 'LandingPage must not hardcode real personal phone numbers');
    assert.ok(source.includes('contact_inquiries'), 'Contact form must persist inquiries to Supabase');
  });

  await t.test('5. SEO metadata is configured in admin/index.html', () => {
    assert.ok(html.includes('name="description"'), 'Missing meta description');
    assert.ok(html.includes('property="og:title"'), 'Missing Open Graph title');
    assert.ok(html.includes('property="og:description"'), 'Missing Open Graph description');
  });
});
