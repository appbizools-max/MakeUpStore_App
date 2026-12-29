import { NextResponse } from 'next/server';
import { getServerSession, isAdminOrStaff } from '@/lib/auth';
import { query } from '@/lib/db';
import { sendFcmV1Message } from '@/lib/fcmPush';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const session = await getServerSession();
    if (!isAdminOrStaff(session)) {
      return NextResponse.json({ sent: false, error: 'Unauthorized: admin or staff session required.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const title = String(body?.title || 'Salbeau').trim();
    const messageBody = String(body?.body || body?.message || '').trim();
    const topic = typeof body?.topic === 'string' && body.topic.trim() ? body.topic.trim() : null;
    let token = typeof body?.token === 'string' && body.token.trim() ? body.token.trim() : null;

    if (!token && !topic && (body?.userIdentifier || body?.userId || body?.phone)) {
      const identifier = String(body.userIdentifier || body.userId || body.phone).trim();
      const userRes = await query<{ fcm_token: string | null }>(
        `SELECT fcm_token FROM users WHERE id = $1 OR phone = $1 LIMIT 1`,
        [identifier]
      );
      token = userRes.rows[0]?.fcm_token || null;
      if (!token) {
        return NextResponse.json({ sent: false, reason: 'no_token' });
      }
    }

    const result = await sendFcmV1Message({
      token,
      topic,
      title,
      body: messageBody,
      data: body?.data && typeof body.data === 'object' ? body.data : {},
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { sent: false, error: err instanceof Error ? err.message : 'FCM push failed' },
      { status: 500 }
    );
  }
}
