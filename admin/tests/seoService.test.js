import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SEO_CONFIG, generateSitemapXml } from '../src/services/seoService.js';

test('SEO: DEFAULT_SEO_CONFIG defines global, pages, entities, and sitemap defaults', () => {
  assert.ok(DEFAULT_SEO_CONFIG.global.defaultTitle);
  assert.ok(DEFAULT_SEO_CONFIG.global.defaultDescription);
  assert.ok(DEFAULT_SEO_CONFIG.pages.home);
  assert.ok(DEFAULT_SEO_CONFIG.pages.about);
  assert.ok(DEFAULT_SEO_CONFIG.pages.services);
  assert.ok(DEFAULT_SEO_CONFIG.pages.appDownload);
  assert.ok(DEFAULT_SEO_CONFIG.pages.contact);
});

test('SEO: generateSitemapXml outputs valid XML with public pages, categories, brands, and products', () => {
  const xml = generateSitemapXml(DEFAULT_SEO_CONFIG, {
    categories: [{ id: 'cat1', name: 'Makeup' }],
    brands: [{ id: 'b1', name: 'Lakme', enabled: true }],
    products: [{ id: 'p1', name: 'Velvet Matte Lipstick', active: true }]
  });
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assert.ok(xml.includes('https://salbeau.com/'));
  assert.ok(xml.includes('#category-makeup'));
  assert.ok(xml.includes('#brand-lakme'));
  assert.ok(xml.includes('#product-velvet-matte-lipstick'));
});

test('SEO Security: Admin & Staff portals enforce noindex and robots.txt disallows private routes', () => {
  const adminDir = path.resolve(import.meta.dirname, '..');
  const adminHtml = fs.readFileSync(path.join(adminDir, 'public/admin/index.html'), 'utf8');
  const staffHtml = fs.readFileSync(path.join(adminDir, 'public/staff/index.html'), 'utf8');
  const robotsTxt = fs.readFileSync(path.join(adminDir, 'public/robots.txt'), 'utf8');

  assert.match(adminHtml, /noindex,\s*nofollow/i);
  assert.match(staffHtml, /noindex,\s*nofollow/i);
  assert.match(robotsTxt, /Disallow:\s*\/admin\//i);
  assert.match(robotsTxt, /Disallow:\s*\/staff\//i);
  assert.match(robotsTxt, /Sitemap:\s*https:\/\/salbeau\.com\/sitemap\.xml/i);
});
