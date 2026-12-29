import { NextResponse } from 'next/server';
import { z } from 'zod';
import { query, withTransaction } from '@/lib/db';
import { getServerSession, isAdminOrStaff, isAdminUser } from '@/lib/auth';
import { toStoredObjectKey, transformTableMediaRow } from '@/lib/s3';

const shadeSchema = z.object({
  shade_name: z.string().min(1).max(120),
  sku: z.string().min(1).max(80),
  hex_color: z.string().max(16).optional(),
  image: z.string().max(500).optional(),
  mrp_override: z.number().nonnegative().nullable().optional(),
  stock: z.number().int().nonnegative().optional(),
});

const productSchema = z.object({
  sku: z.string().min(1).max(80),
  barcode: z.string().max(80).optional(),
  name: z.string().min(1).max(200),
  brand_name: z.string().min(1).max(120),
  category_name: z.string().min(1).max(120),
  subcategory_name: z.string().max(120).optional(),
  description: z.string().max(4000).optional(),
  mrp: z.number().nonnegative(),
  general_price: z.number().nonnegative().optional(),
  salon_price: z.number().nonnegative().optional(),
  artist_price: z.number().nonnegative().optional(),
  beautician_price: z.number().nonnegative().optional(),
  stock: z.number().int().nonnegative().optional(),
  image: z.string().max(500).optional(),
  attributes: z.record(z.unknown()).optional(),
  shades: z.array(shadeSchema).optional(),
});

export async function GET() {
  const session = await getServerSession();
  if (!isAdminOrStaff(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const res = await query(
    `SELECT p.*, COALESCE(
      (SELECT json_agg(s.* ORDER BY s.created_at ASC)
       FROM product_shades s
       WHERE s.product_id = p.id AND s.is_deleted = FALSE), '[]'::json
    ) AS shades
     FROM products p
     WHERE p.is_deleted = FALSE
     ORDER BY p.created_at DESC
     LIMIT 200`
  );
  const resolvedProducts = res.rows.map((r) => transformTableMediaRow('products', r as Record<string, unknown>, 'read'));
  return NextResponse.json({ products: resolvedProducts });
}

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!isAdminOrStaff(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }
  const parsed = productSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Validation failed', details: parsed.error.flatten() }, { status: 400 });
  }

  const d = parsed.data;
  const approvalStatus = isAdminUser(session) ? 'approved' : 'pending';

  const created = await withTransaction(async (client) => {
    const prodRes = await client.query(
      `INSERT INTO products (
        sku, barcode, name, brand_name, category_name, subcategory_name, description,
        mrp, general_price, salon_price, artist_price, beautician_price,
        stock, image, attributes, approval_status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16)
      RETURNING *`,
      [
        d.sku.trim().toUpperCase(),
        d.barcode || '',
        d.name.trim(),
        d.brand_name.trim(),
        d.category_name.trim(),
        d.subcategory_name || '',
        d.description || '',
        d.mrp,
        d.general_price ?? d.mrp,
        d.salon_price ?? d.mrp,
        d.artist_price ?? d.mrp,
        d.beautician_price ?? d.mrp,
        d.stock ?? 0,
        String(toStoredObjectKey(d.image || '') || ''),
        JSON.stringify(d.attributes || {}),
        approvalStatus,
      ]
    );
    const product = prodRes.rows[0];

    if (d.shades && d.shades.length > 0) {
      for (const s of d.shades) {
        await client.query(
          `INSERT INTO product_shades (product_id, shade_name, sku, hex_color, image, mrp_override, stock)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [product.id, s.shade_name, s.sku, s.hex_color || '#D81B60', String(toStoredObjectKey(s.image || '') || ''), s.mrp_override ?? null, s.stock ?? 0]
        );
      }
    }
    return transformTableMediaRow('products', product as Record<string, unknown>, 'read');
  });

  return NextResponse.json({ product: created }, { status: 201 });
}

export async function DELETE(req: Request) {
  const session = await getServerSession();
  if (!isAdminOrStaff(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  const reason = url.searchParams.get('reason') || 'Deleted from Admin Catalog';
  if (!id) {
    return NextResponse.json({ error: 'Product id required' }, { status: 400 });
  }

  const deleted = await withTransaction(async (client) => {
    const existing = await client.query(`SELECT * FROM products WHERE id = $1 AND is_deleted = FALSE`, [id]);
    if (existing.rows.length === 0) return null;
    const prod = existing.rows[0];

    await client.query(`UPDATE products SET is_deleted = TRUE, deleted_at = NOW() WHERE id = $1`, [id]);
    await client.query(
      `INSERT INTO recycle_bin (module, record_id, record_name, deleted_by_id, deleted_by_name, deleted_by_role, deletion_reason, record_snapshot)
       VALUES ('products', $1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [prod.id, prod.name, session!.sub, session!.name, session!.role, reason, JSON.stringify(prod)]
    );
    return prod;
  });

  if (!deleted) {
    return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  }
  return NextResponse.json({ deleted: true, id });
}
