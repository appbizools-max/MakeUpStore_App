import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getServerSession } from '@/lib/auth';
import { resolveEffectiveRole, sanitizeProductForRole } from '@/lib/pricing';
import { transformTableMediaRow } from '@/lib/s3';

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const category = url.searchParams.get('category')?.trim() || '';
    const brand = url.searchParams.get('brand')?.trim() || '';
    const q = url.searchParams.get('q')?.trim() || '';
    const page = Math.max(1, Number(url.searchParams.get('page') || 1));
    const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit') || 100)));
    const offset = (page - 1) * limit;

    const session = await getServerSession();
    const effectiveRole = resolveEffectiveRole(session?.role, session?.b2bVerified);

    const filters: string[] = ['p.is_deleted = FALSE', 'p.enabled = TRUE', "p.approval_status = 'approved'"];
    const params: unknown[] = [];

    if (category) {
      params.push(category);
      filters.push(`LOWER(p.category_name) = LOWER($${params.length})`);
    }
    if (brand) {
      params.push(brand);
      filters.push(`LOWER(p.brand_name) = LOWER($${params.length})`);
    }
    if (q) {
      params.push(`%${q}%`);
      filters.push(`(p.name ILIKE $${params.length} OR p.brand_name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`);
    }

    const whereClause = filters.join(' AND ');
    const listParams = [...params, limit, offset];
    const includeMeta = page === 1;

    const productsQuery = query(
      `SELECT p.id, p.sku, p.barcode, p.name, p.brand_id, p.brand_name, p.category_id,
              COALESCE(NULLIF(p.category_name, ''), p.category, '') AS category_name,
              COALESCE(NULLIF(p.category, ''), p.category_name, '') AS category,
              COALESCE(NULLIF(p.subcategory_name, ''), p.subcategory, '') AS subcategory_name,
              COALESCE(NULLIF(p.subcategory, ''), p.subcategory_name, '') AS subcategory,
              p.description, p.how_to_use, p.mrp, p.general_price, p.salon_price, p.artist_price, p.beautician_price,
              p.stock, p.image, p.images, p.attributes, p.specifications, p.additional_info, p.highlights,
              p.quantity_tiers, p.channel_visibility, p.b2b_enabled,
              p.is_trending, p.is_bestseller, p.is_featured,
              COALESCE(ps.shades_json, p.shades, '[]'::jsonb) AS shades
       FROM products p
       LEFT JOIN (
         SELECT s.product_id,
                jsonb_agg(jsonb_build_object(
                  'id', s.id,
                  'shade_name', s.shade_name,
                  'sku', s.sku,
                  'hex_color', s.hex_color,
                  'image', s.image,
                  'mrp_override', s.mrp_override,
                  'stock', s.stock
                ) ORDER BY s.created_at ASC) AS shades_json
         FROM product_shades s
         WHERE s.is_deleted = FALSE AND s.enabled = TRUE AND s.stock >= 0
         GROUP BY s.product_id
       ) ps ON ps.product_id = p.id
       WHERE ${whereClause}
       ORDER BY p.is_trending DESC, p.created_at DESC
       LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams
    );

    const totalQuery = query<{ count: string }>(`SELECT COUNT(*) AS count FROM products p WHERE ${whereClause}`, params);

    const [categoriesRes, subcategoriesRes, brandsRes, bannersRes, settingsRes, productsRes, totalRes] = await Promise.all([
      includeMeta
        ? query(`SELECT id, name, slug, image, sort_order FROM categories WHERE is_deleted = FALSE AND enabled = TRUE ORDER BY sort_order ASC, name ASC`)
        : Promise.resolve({ rows: [] }),
      includeMeta
        ? query(`SELECT id, category_id, name, slug, image, sort_order, enabled FROM subcategories WHERE is_deleted = FALSE AND enabled = TRUE ORDER BY sort_order ASC, name ASC`)
        : Promise.resolve({ rows: [] }),
      includeMeta
        ? query(`SELECT id, name, slug, logo, category, categories, subcategories, sort_order, COALESCE(is_top_brand, FALSE) AS is_top_brand, COALESCE(top_brand_order, 0) AS top_brand_order FROM brands WHERE is_deleted = FALSE AND enabled = TRUE AND id NOT LIKE 'app_%' AND id NOT LIKE 'salbeau_%' ORDER BY sort_order ASC, name ASC`)
        : Promise.resolve({ rows: [] }),
      includeMeta
        ? query(`SELECT id, title, layer, category_name, image_url, target_audience, sort_order FROM banners WHERE is_deleted = FALSE AND enabled = TRUE ORDER BY sort_order ASC`)
        : Promise.resolve({ rows: [] }),
      includeMeta
        ? query(`SELECT logo FROM brands WHERE id = 'salbeau_store_settings' LIMIT 1`)
        : Promise.resolve({ rows: [] }),
      productsQuery,
      totalQuery,
    ]);

    const categories = categoriesRes.rows.map((r) => transformTableMediaRow('categories', r as Record<string, unknown>, 'read'));
    const subcategories = subcategoriesRes.rows.map((r) => transformTableMediaRow('subcategories', r as Record<string, unknown>, 'read'));
    const brands = brandsRes.rows.map((r) => transformTableMediaRow('brands', r as Record<string, unknown>, 'read'));
    const banners = bannersRes.rows.map((r) => transformTableMediaRow('banners', r as Record<string, unknown>, 'read'));
    const products = productsRes.rows.map((p) =>
      sanitizeProductForRole(transformTableMediaRow('products', p as Record<string, unknown>, 'read'), effectiveRole)
    );
    let storeSettings = null;
    if (settingsRes.rows[0]?.logo) {
      const resolvedSettingsRow = transformTableMediaRow(
        'brands',
        { id: 'salbeau_store_settings', logo: settingsRes.rows[0].logo },
        'read'
      );
      try { storeSettings = JSON.parse(String(resolvedSettingsRow.logo || '')); } catch { /* ignore */ }
    }

    return NextResponse.json({
      categories,
      subcategories,
      brands,
      banners,
      storeSettings,
      products,
      pagination: {
        page,
        limit,
        total: Number(totalRes.rows[0]?.count || 0),
      },
      effectiveRole,
    });
  } catch (err) {
    return NextResponse.json(
      { error: 'Failed to load catalog', message: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
