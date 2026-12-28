import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getServerSession } from '@/lib/auth';
import { resolveEffectiveRole, sanitizeProductForRole } from '@/lib/pricing';
import { transformTableMediaRow } from '@/lib/s3';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = await getServerSession();
  const effectiveRole = resolveEffectiveRole(session?.role, session?.b2bVerified);

  const res = await query(
    `SELECT p.*, COALESCE(
      (SELECT json_agg(json_build_object(
        'id', s.id,
        'shade_name', s.shade_name,
        'sku', s.sku,
        'hex_color', s.hex_color,
        'image', s.image,
        'mrp_override', s.mrp_override,
        'stock', s.stock
      ) ORDER BY s.created_at ASC)
      FROM product_shades s
      WHERE s.product_id = p.id AND s.is_deleted = FALSE AND s.enabled = TRUE),
      '[]'::json
    ) AS shades
     FROM products p
     WHERE p.id = $1 AND p.is_deleted = FALSE AND p.enabled = TRUE
     LIMIT 1`,
    [id]
  );

  if (res.rows.length === 0) {
    return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  }

  const resolved = transformTableMediaRow('products', res.rows[0] as Record<string, unknown>, 'read');
  return NextResponse.json({ product: sanitizeProductForRole(resolved, effectiveRole) });
}
