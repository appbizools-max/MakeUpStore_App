import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/salbeau_db';
const pool = new pg.Pool({ connectionString });

async function migrate() {
  const schemaSql = fs.readFileSync(path.join(rootDir, 'src', 'db', 'schema.sql'), 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(schemaSql);
    await client.query(`
      ALTER TABLE brands
      ADD COLUMN IF NOT EXISTS categories JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS subcategories JSONB NOT NULL DEFAULT '[]'::jsonb
    `);

    await client.query(`
      ALTER TABLE products
      ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS subcategory TEXT DEFAULT '',
      ADD COLUMN IF NOT EXISTS how_to_use TEXT DEFAULT '',
      ADD COLUMN IF NOT EXISTS shades JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS specifications JSONB NOT NULL DEFAULT '{}'::jsonb,
      ADD COLUMN IF NOT EXISTS additional_info JSONB NOT NULL DEFAULT '{}'::jsonb,
      ADD COLUMN IF NOT EXISTS highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS variant_type TEXT DEFAULT 'Standard',
      ADD COLUMN IF NOT EXISTS product_type TEXT DEFAULT 'Standard',
      ADD COLUMN IF NOT EXISTS product_family TEXT DEFAULT '',
      ADD COLUMN IF NOT EXISTS b2b_enabled BOOLEAN NOT NULL DEFAULT TRUE
    `);

    await client.query(`
      ALTER TABLE orders
      ADD COLUMN IF NOT EXISTS shipping_address JSONB NOT NULL DEFAULT '{}'::jsonb
    `);

    await client.query(`
      ALTER TABLE order_items
      ADD COLUMN IF NOT EXISTS brand_name TEXT DEFAULT '',
      ADD COLUMN IF NOT EXISTS product_image TEXT DEFAULT ''
    `);

    // ── Database-Level Atomic Order Reference ID Generator (DDMMYY/USERORDER/NNNNN) ──
    await client.query(`
      CREATE OR REPLACE FUNCTION generate_order_reference(p_user_key TEXT, p_created_at TIMESTAMPTZ DEFAULT NOW())
      RETURNS TEXT AS $$
      DECLARE
        v_ist_ts TIMESTAMP;
        v_ist_date DATE;
        v_date_part TEXT;
        v_user_seq BIGINT;
        v_daily_seq BIGINT;
        v_clean_key TEXT;
      BEGIN
        v_ist_ts := COALESCE(p_created_at, NOW()) AT TIME ZONE 'Asia/Kolkata';
        v_ist_date := v_ist_ts::date;
        v_date_part := to_char(v_ist_ts, 'DDMMYY');
        v_clean_key := COALESCE(NULLIF(btrim(p_user_key), ''), 'guest');

        INSERT INTO order_user_sequences (user_key, last_seq)
        VALUES (v_clean_key, 1)
        ON CONFLICT (user_key)
        DO UPDATE SET last_seq = order_user_sequences.last_seq + 1
        RETURNING last_seq INTO v_user_seq;

        INSERT INTO order_daily_sequences (order_date, last_seq)
        VALUES (v_ist_date, 1)
        ON CONFLICT (order_date)
        DO UPDATE SET last_seq = order_daily_sequences.last_seq + 1
        RETURNING last_seq INTO v_daily_seq;

        RETURN v_date_part || '/' || lpad(v_user_seq::text, 2, '0') || '/' || lpad(v_daily_seq::text, 5, '0');
      END;
      $$ LANGUAGE plpgsql;
    `);

    await client.query(`
      CREATE OR REPLACE FUNCTION trg_fn_assign_order_number()
      RETURNS TRIGGER AS $$
      BEGIN
        IF NEW.order_number IS NULL OR btrim(NEW.order_number) = '' THEN
          NEW.order_number := generate_order_reference(
            COALESCE(NEW.user_id, NEW.customer_phone, 'guest'),
            NEW.created_at
          );
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await client.query(`DROP TRIGGER IF EXISTS trg_assign_order_number ON orders`);
    await client.query(`
      CREATE TRIGGER trg_assign_order_number
      BEFORE INSERT ON orders
      FOR EACH ROW
      EXECUTE FUNCTION trg_fn_assign_order_number()
    `);

    // Backfill any legacy orders not yet in DDMMYY/USERORDER/NNNNN format
    await client.query(`
      DO $$
      DECLARE
        rec RECORD;
      BEGIN
        FOR rec IN
          SELECT id, user_id, customer_phone, created_at
          FROM orders
          WHERE order_number IS NULL
             OR btrim(order_number) = ''
             OR order_number !~ '^[0-9]{6}/[0-9]{2,}/[0-9]{5}$'
          ORDER BY created_at ASC, id ASC
        LOOP
          UPDATE orders
          SET order_number = generate_order_reference(
            COALESCE(rec.user_id, rec.customer_phone, 'guest'),
            rec.created_at
          )
          WHERE id = rec.id;
        END LOOP;
      END $$;
    `);

    // ── Database-Level Unique Sequential User ID Generation (B2B-YY-000001 / B2C-YY-000001) ──
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS user_code TEXT`);
    await client.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_user_code_unique ON users (user_code) WHERE user_code IS NOT NULL`);
    await client.query(`CREATE SEQUENCE IF NOT EXISTS seq_user_code_b2b START 1`);
    await client.query(`CREATE SEQUENCE IF NOT EXISTS seq_user_code_b2c START 1`);

    await client.query(`
      CREATE OR REPLACE FUNCTION generate_user_code(p_role TEXT, p_created_at TIMESTAMPTZ DEFAULT NOW())
      RETURNS TEXT AS $$
      DECLARE
        v_prefix TEXT;
        v_year TEXT;
        v_seq BIGINT;
      BEGIN
        IF lower(COALESCE(p_role, 'general')) IN ('salon', 'artist', 'beautician', 'b2b') THEN
          v_prefix := 'B2B';
          v_seq := nextval('seq_user_code_b2b');
        ELSE
          v_prefix := 'B2C';
          v_seq := nextval('seq_user_code_b2c');
        END IF;
        v_year := to_char(COALESCE(p_created_at, NOW()) AT TIME ZONE 'Asia/Kolkata', 'YY');
        RETURN v_prefix || '-' || v_year || '-' || lpad(v_seq::text, 6, '0');
      END;
      $$ LANGUAGE plpgsql;
    `);

    await client.query(`
      CREATE OR REPLACE FUNCTION trg_fn_assign_user_code()
      RETURNS TRIGGER AS $$
      BEGIN
        IF TG_OP = 'INSERT' THEN
          IF NEW.user_code IS NULL OR btrim(NEW.user_code) = '' THEN
            NEW.user_code := generate_user_code(NEW.role, NEW.created_at);
          END IF;
        ELSIF TG_OP = 'UPDATE' THEN
          -- Never duplicate, overwrite, or reuse an already assigned User ID
          IF OLD.user_code IS NOT NULL AND btrim(OLD.user_code) <> '' THEN
            NEW.user_code := OLD.user_code;
          ELSIF NEW.user_code IS NULL OR btrim(NEW.user_code) = '' THEN
            NEW.user_code := generate_user_code(NEW.role, COALESCE(NEW.created_at, OLD.created_at));
          END IF;
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await client.query(`DROP TRIGGER IF EXISTS trg_assign_user_code ON users`);
    await client.query(`
      CREATE TRIGGER trg_assign_user_code
      BEFORE INSERT OR UPDATE ON users
      FOR EACH ROW
      EXECUTE FUNCTION trg_fn_assign_user_code()
    `);

    // Backfill any existing users missing a user_code in chronological order
    await client.query(`
      DO $$
      DECLARE
        rec RECORD;
      BEGIN
        FOR rec IN
          SELECT id, role, created_at
          FROM users
          WHERE user_code IS NULL OR btrim(user_code) = ''
          ORDER BY created_at ASC, id ASC
        LOOP
          UPDATE users
          SET user_code = generate_user_code(rec.role, rec.created_at)
          WHERE id = rec.id AND (user_code IS NULL OR btrim(user_code) = '');
        END LOOP;
      END $$;
    `);

    // Default Pricing Rules (₹0 default role discounts + Bulk toggle ON)
    await client.query(
      `INSERT INTO app_configs (key, value, updated_by)
       VALUES ($1, $2::jsonb, 'system')
       ON CONFLICT (key) DO NOTHING`,
      [
        'pricing_rules',
        JSON.stringify({
          roleDiscounts: { general: 0, salon: 0, artist: 0, beautician: 0 },
          applyToBulkUpload: true,
          quantityTiers: [
            { label: '1-2 units', minQty: 1, maxQty: 2, additionalDiscount: 0 },
            { label: '3-4 units', minQty: 3, maxQty: 4, additionalDiscount: 3 },
            { label: '5-9 units', minQty: 5, maxQty: 9, additionalDiscount: 6 },
            { label: '10+ units', minQty: 10, maxQty: null, additionalDiscount: 10 }
          ]
        })
      ]
    );

    // Bootstrap default Admin account if none exists
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@salbeau.com';
    const adminPass = process.env.ADMIN_PASSWORD || 'Admin@123';
    const passHash = await bcrypt.hash(adminPass, 10);
    await client.query(
      `INSERT INTO employees (id, employee_code, name, email, password_hash, role, permissions)
       VALUES ('emp_root_admin', 'ADM-0001', 'Root Administrator', $1, $2, 'admin', '{"all": true}'::jsonb)
       ON CONFLICT (email) DO NOTHING`,
      [adminEmail, passHash]
    );

    await client.query('COMMIT');
    console.log('PostgreSQL migration completed successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
