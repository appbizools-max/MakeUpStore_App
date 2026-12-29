import { NextResponse } from 'next/server';
import { query, withTransaction } from '@/lib/db';
import { getServerSession, isAdminUser } from '@/lib/auth';

export async function GET() {
  const session = await getServerSession();
  if (!isAdminUser(session)) {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
  }

  const res = await query(
    `SELECT id, module, record_id, record_name, deleted_by_id, deleted_by_name, deleted_by_role,
            deletion_reason, status, deleted_at, scheduled_permanent_deletion_at, restored_at, restored_by
     FROM recycle_bin
     WHERE status = 'deleted'
     ORDER BY deleted_at DESC
     LIMIT 200`
  );
  return NextResponse.json({ entries: res.rows });
}

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!isAdminUser(session)) {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }
  const { action, id } = body as { action?: string; id?: string };
  if (!id || !action || !['restore', 'permanent_delete'].includes(action)) {
    return NextResponse.json({ error: 'Invalid recycle bin action' }, { status: 400 });
  }

  const result = await withTransaction(async (client) => {
    const entryRes = await client.query(`SELECT * FROM recycle_bin WHERE id = $1 AND status = 'deleted'`, [id]);
    const entry = entryRes.rows[0];
    if (!entry) return null;

    if (action === 'restore') {
      if (entry.module === 'products') {
        await client.query(`UPDATE products SET is_deleted = FALSE, deleted_at = NULL WHERE id = $1`, [entry.record_id]);
      }
      await client.query(
        `UPDATE recycle_bin SET status = 'restored', restored_at = NOW(), restored_by = $2 WHERE id = $1`,
        [id, session!.name]
      );
      return { restored: true, id };
    }

    if (entry.module === 'products') {
      await client.query(`DELETE FROM products WHERE id = $1`, [entry.record_id]);
    }
    await client.query(`UPDATE recycle_bin SET status = 'permanently_deleted' WHERE id = $1`, [id]);
    return { permanentlyDeleted: true, id };
  });

  if (!result) {
    return NextResponse.json({ error: 'Recycle bin record not found' }, { status: 404 });
  }
  return NextResponse.json(result);
}
