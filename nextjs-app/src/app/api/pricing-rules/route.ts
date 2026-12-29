import { NextResponse } from 'next/server';
import { z } from 'zod';
import { query } from '@/lib/db';
import { getServerSession, isAdminUser } from '@/lib/auth';
import { DEFAULT_PRICING_RULES } from '@/lib/pricing';

const pricingRulesSchema = z.object({
  roleDiscounts: z.object({
    general: z.number().min(0).max(99),
    salon: z.number().min(0).max(99),
    artist: z.number().min(0).max(99),
    beautician: z.number().min(0).max(99),
  }),
  applyToBulkUpload: z.boolean(),
  quantityTiers: z.array(
    z.object({
      label: z.string().min(1),
      minQty: z.number().int().min(1),
      maxQty: z.number().int().nullable(),
      additionalDiscount: z.number().min(0).max(99),
    })
  ),
});

export async function GET() {
  const res = await query<{ value: typeof DEFAULT_PRICING_RULES }>(
    `SELECT value FROM app_configs WHERE key = 'pricing_rules'`
  );
  return NextResponse.json({ pricingRules: res.rows[0]?.value || DEFAULT_PRICING_RULES });
}

export async function PUT(req: Request) {
  const session = await getServerSession();
  if (!isAdminUser(session)) {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }
  const parsed = pricingRulesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid pricing rules', details: parsed.error.flatten() }, { status: 400 });
  }

  await query(
    `INSERT INTO app_configs (key, value, updated_by, updated_at)
     VALUES ('pricing_rules', $1::jsonb, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [JSON.stringify(parsed.data), session!.name]
  );

  return NextResponse.json({ pricingRules: parsed.data });
}
