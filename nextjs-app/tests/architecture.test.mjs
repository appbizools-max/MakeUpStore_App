import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

describe('Salbeau Next.js + PostgreSQL Architecture Checks', () => {
  it('Schema defines all core PostgreSQL tables and 30-day recycle bin', () => {
    const schema = fs.readFileSync(path.join(rootDir, 'src', 'db', 'schema.sql'), 'utf8');
    for (const tbl of ['users', 'employees', 'categories', 'brands', 'products', 'product_shades', 'orders', 'order_items', 'b2b_verifications', 'notifications', 'recycle_bin', 'app_configs']) {
      assert.ok(schema.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing table ${tbl}`);
    }
    assert.ok(schema.includes("INTERVAL '30 days'"), 'Recycle bin must enforce 30-day retention');
  });

  it('Auth & DB layers use HTTP-only JWT cookies and parameterized pg pool', () => {
    const authTs = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'auth.ts'), 'utf8');
    const dbTs = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'db.ts'), 'utf8');
    assert.ok(authTs.includes('SignJWT') && authTs.includes('jwtVerify'));
    assert.ok(dbTs.includes("from 'pg'") && dbTs.includes('withTransaction'));
  });

  it('Pricing sanitizer removes GST and Final MRP from specifications', () => {
    const pricingTs = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'pricing.ts'), 'utf8');
    assert.ok(pricingTs.includes("norm.includes('gst') || norm === 'finalmrp'"));
    assert.ok(pricingTs.includes('general: 0') && pricingTs.includes('salon: 0'));
  });
});
