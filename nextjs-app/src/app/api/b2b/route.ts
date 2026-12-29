import { NextResponse } from 'next/server';
import { z } from 'zod';
import { query, withTransaction } from '@/lib/db';
import { getServerSession, isAdminUser } from '@/lib/auth';

const b2bSubmitSchema = z.object({
  role: z.enum(['salon', 'artist', 'beautician']),
  businessName: z.string().min(2).max(150),
  gstNo: z.string().max(30).optional(),
  documentType: z.string().min(2).max(80),
  documentUrl: z.string().min(1).max(1000),
});

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (isAdminUser(session)) {
    const res = await query(
      `SELECT v.*, u.phone, u.name AS user_name
       FROM b2b_verifications v
       JOIN users u ON u.id = v.user_id
       ORDER BY v.created_at DESC`
    );
    return NextResponse.json({ verifications: res.rows });
  }

  const res = await query(
    `SELECT * FROM b2b_verifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [session.sub]
  );
  return NextResponse.json({ verification: res.rows[0] || null });
}

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session || session.actorType !== 'customer') {
    return NextResponse.json({ error: 'Customer session required' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }
  const parsed = b2bSubmitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid B2B payload', details: parsed.error.flatten() }, { status: 400 });
  }

  const d = parsed.data;
  const created = await withTransaction(async (client) => {
    const res = await client.query(
      `INSERT INTO b2b_verifications (user_id, role, business_name, gst_no, document_type, document_url, status)
       VALUES ($1,$2,$3,$4,$5,$6,'pending')
       RETURNING *`,
      [session.sub, d.role, d.businessName, d.gstNo || '', d.documentType, d.documentUrl]
    );
    await client.query(
      `UPDATE users SET role = $2, business_name = $3, gst_no = $4, verification_status = 'pending', updated_at = NOW()
       WHERE id = $1`,
      [session.sub, d.role, d.businessName, d.gstNo || '']
    );
    await client.query(
      `INSERT INTO notifications (target, user_id, title, message, type)
       VALUES ('admin', $1, 'New B2B Verification', $2, 'b2b')`,
      [session.sub, `${d.businessName} (${d.role}) submitted verification documents.`]
    );
    return res.rows[0];
  });

  return NextResponse.json({ verification: created }, { status: 201 });
}

export async function PATCH(req: Request) {
  const session = await getServerSession();
  if (!isAdminUser(session)) {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const { id, action, notes } = (body && typeof body === 'object' ? body : {}) as { id?: string; action?: string; notes?: string };
  if (!id || !action || !['approved', 'rejected', 'info_requested'].includes(action)) {
    return NextResponse.json({ error: 'Invalid verification action' }, { status: 400 });
  }

  const updated = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE b2b_verifications
       SET status = $2, reviewer_notes = $3, reviewed_by = $4, reviewed_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, action, notes || '', session!.name]
    );
    const v = res.rows[0];
    if (!v) return null;

    await client.query(
      `UPDATE users
       SET b2b_verified = $2, verification_status = $3, updated_at = NOW()
       WHERE id = $1`,
      [v.user_id, action === 'approved', action]
    );
    return v;
  });

  if (!updated) {
    return NextResponse.json({ error: 'Verification record not found' }, { status: 404 });
  }
  return NextResponse.json({ verification: updated });
}
