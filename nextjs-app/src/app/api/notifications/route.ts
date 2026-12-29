import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getServerSession, isAdminOrStaff } from '@/lib/auth';

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ notifications: [] });
  }

  const target = isAdminOrStaff(session) ? 'admin' : 'customer';
  const res = await query(
    `SELECT id, target, user_id, title, message, type, is_read, created_at
     FROM notifications
     WHERE target = $1 AND is_cleared = FALSE
     ORDER BY created_at DESC
     LIMIT 50`,
    [target]
  );
  return NextResponse.json({ notifications: res.rows });
}

export async function PATCH(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }
  const { action, id } = body as { action?: string; id?: string };
  const target = isAdminOrStaff(session) ? 'admin' : 'customer';

  if (action === 'mark_read' && id) {
    await query(`UPDATE notifications SET is_read = TRUE WHERE id = $1 AND target = $2`, [id, target]);
  } else if (action === 'mark_all_read') {
    await query(`UPDATE notifications SET is_read = TRUE WHERE target = $1`, [target]);
  } else if (action === 'clear' && id) {
    await query(`UPDATE notifications SET is_cleared = TRUE WHERE id = $1 AND target = $2`, [id, target]);
  } else if (action === 'clear_all') {
    await query(`UPDATE notifications SET is_cleared = TRUE WHERE target = $1`, [target]);
  }

  return NextResponse.json({ ok: true });
}
