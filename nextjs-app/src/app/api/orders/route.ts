import { NextResponse } from 'next/server';
import { z } from 'zod';
import { query, withTransaction } from '@/lib/db';
import { getServerSession, isAdminOrStaff } from '@/lib/auth';
import { computeUnitPrice, DEFAULT_PRICING_RULES, resolveEffectiveRole } from '@/lib/pricing';

const orderSchema = z.object({
  customerName: z.string().min(1).max(120),
  customerPhone: z.string().min(6).max(25),
  deliveryAddress: z.string().min(1).max(1500),
  shippingAddress: z.record(z.any()).nullable().optional(),
  paymentMethod: z.enum(['cod', 'upi']),
  upiReference: z.string().max(100).nullable().optional(),
  items: z.array(
    z.object({
      productId: z.union([z.string().min(1), z.number()]).transform(String),
      shadeId: z.union([z.string(), z.number()]).transform(String).nullable().optional(),
      quantity: z.coerce.number().int().min(1).max(500),
    })
  ).min(1),
});

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (isAdminOrStaff(session)) {
    const res = await query(
      `SELECT o.*, u.user_code AS customer_code, COALESCE(
        (SELECT json_agg(oi.*) FROM order_items oi WHERE oi.order_id = o.id), '[]'::json
      ) AS items
       FROM orders o
       LEFT JOIN users u ON u.id = o.user_id
       WHERE o.is_deleted = FALSE
       ORDER BY o.created_at DESC
       LIMIT 200`
    );
    return NextResponse.json({ orders: res.rows });
  }

  const res = await query(
    `SELECT o.*, u.user_code AS customer_code, COALESCE(
      (SELECT json_agg(oi.*) FROM order_items oi WHERE oi.order_id = o.id), '[]'::json
    ) AS items
     FROM orders o
     LEFT JOIN users u ON u.id = o.user_id
     WHERE o.user_id = $1 AND o.is_deleted = FALSE
     ORDER BY o.created_at DESC`,
    [session.sub]
  );
  return NextResponse.json({ orders: res.rows });
}

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Authentication required to place orders' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }
  const parsed = orderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid order payload', details: parsed.error.flatten() }, { status: 400 });
  }

  const effectiveRole = resolveEffectiveRole(session.role, session.b2bVerified);

  const createdOrder = await withTransaction(async (client) => {
    const rulesRes = await client.query<{ value: typeof DEFAULT_PRICING_RULES }>(
      `SELECT value FROM app_configs WHERE key = 'pricing_rules'`
    );
    const tiers = rulesRes.rows[0]?.value?.quantityTiers || DEFAULT_PRICING_RULES.quantityTiers;

    let subtotal = 0;
    const computedItems: Array<{
      productId: string;
      shadeId: string | null;
      productName: string;
      brandName: string;
      productImage: string;
      shadeName: string;
      sku: string;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
    }> = [];

    for (const item of parsed.data.items) {
      const prodRes = await client.query(
        `SELECT id, name, brand_name, image, sku, mrp, general_price, salon_price, artist_price, beautician_price
         FROM products WHERE id = $1 AND is_deleted = FALSE AND enabled = TRUE`,
        [item.productId]
      );
      const prod = prodRes.rows[0];
      if (!prod) {
        throw new Error(`Product ${item.productId} is unavailable`);
      }

      let shadeId: string | null = null;
      let shadeName = '';
      let sku = prod.sku;
      let itemImage = prod.image || '';
      if (item.shadeId) {
        const shRes = await client.query(
          `SELECT id, shade_name, sku, image, mrp_override FROM product_shades WHERE id = $1 AND product_id = $2 AND is_deleted = FALSE`,
          [item.shadeId, prod.id]
        );
        if (shRes.rows[0]) {
          shadeId = shRes.rows[0].id;
          shadeName = shRes.rows[0].shade_name;
          sku = shRes.rows[0].sku || sku;
          if (shRes.rows[0].image) itemImage = shRes.rows[0].image;
        }
      }

      const unitPrice = computeUnitPrice(prod, effectiveRole, item.quantity, tiers);
      const lineTotal = unitPrice * item.quantity;
      subtotal += lineTotal;
      computedItems.push({
        productId: prod.id,
        shadeId,
        productName: prod.name,
        brandName: prod.brand_name || '',
        productImage: itemImage,
        shadeName,
        sku,
        quantity: item.quantity,
        unitPrice,
        lineTotal,
      });
    }

    // Compute delivery fee dynamically from Admin-configured store settings
    let deliveryFee = 0;
    const settingsRes = await client.query<{ logo: string }>(
      `SELECT logo FROM brands WHERE id = 'salbeau_store_settings' LIMIT 1`
    );
    let deliveryCfg: Record<string, unknown> = {};
    if (settingsRes.rows[0]?.logo) {
      try {
        const parsedSettings = JSON.parse(settingsRes.rows[0].logo);
        if (parsedSettings?.delivery && typeof parsedSettings.delivery === 'object') {
          deliveryCfg = parsedSettings.delivery as Record<string, unknown>;
        }
      } catch { /* ignore invalid JSON */ }
    }
    const enableFreeThreshold = deliveryCfg.enableFreeDeliveryThreshold !== false;
    const freeThreshold = Number(deliveryCfg.freeDeliveryThreshold ?? deliveryCfg.freeDeliveryMinOrder ?? 499);
    const fixedFee = Number(deliveryCfg.fixedDeliveryFee ?? deliveryCfg.standardDeliveryFee ?? 49);
    if (enableFreeThreshold && subtotal >= freeThreshold) {
      deliveryFee = 0;
    } else {
      deliveryFee = Math.max(0, fixedFee);
    }

    const totalAmount = subtotal + deliveryFee;

    const ordRes = await client.query(
      `INSERT INTO orders (
        order_number, user_id, customer_name, customer_phone, user_role,
        delivery_address, shipping_address, payment_method, payment_status, upi_reference, subtotal, delivery_fee, total_amount
      ) VALUES ('', $1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12)
      RETURNING *`,
      [
        session.sub,
        parsed.data.customerName,
        parsed.data.customerPhone,
        effectiveRole,
        parsed.data.deliveryAddress,
        JSON.stringify(parsed.data.shippingAddress || {}),
        parsed.data.paymentMethod,
        parsed.data.paymentMethod === 'upi' ? 'submitted' : 'pending',
        parsed.data.upiReference || '',
        subtotal,
        deliveryFee,
        totalAmount,
      ]
    );
    const order = ordRes.rows[0];
    const orderNumber = order.order_number;

    for (const ci of computedItems) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, shade_id, product_name, brand_name, product_image, shade_name, sku, quantity, unit_price, line_total)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [order.id, ci.productId, ci.shadeId, ci.productName, ci.brandName, ci.productImage, ci.shadeName, ci.sku, ci.quantity, ci.unitPrice, ci.lineTotal]
      );
    }

    await client.query(
      `INSERT INTO notifications (target, user_id, title, message, type)
       VALUES ('admin', $1, $2, $3, 'order')`,
      [session.sub, `New Order ${orderNumber}`, `${parsed.data.customerName} placed an order for ₹${totalAmount}`]
    );

    return { ...order, items: computedItems };
  });

  return NextResponse.json({ order: createdOrder }, { status: 201 });
}
