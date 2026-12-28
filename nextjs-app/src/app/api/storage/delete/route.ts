import { NextResponse } from 'next/server';
import { getServerSession, isAdminOrStaff } from '@/lib/auth';
import { deleteKeysFromS3 } from '@/lib/s3';

export const runtime = 'nodejs';

async function handleDelete(req: Request) {
  try {
    const session = await getServerSession();
    if (!isAdminOrStaff(session)) {
      return NextResponse.json({ ok: false, error: 'Unauthorized: Admin or staff session required.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const candidates: string[] = [];

    if (typeof body?.key === 'string') candidates.push(body.key);
    if (typeof body?.url === 'string') candidates.push(body.url);
    if (Array.isArray(body?.keys)) {
      for (const k of body.keys) if (typeof k === 'string') candidates.push(k);
    }
    if (Array.isArray(body?.urls)) {
      for (const u of body.urls) if (typeof u === 'string') candidates.push(u);
    }

    if (candidates.length === 0) {
      return NextResponse.json({ ok: false, error: 'No key or url provided.' }, { status: 400 });
    }

    const deletedKeys = await deleteKeysFromS3(candidates);
    return NextResponse.json({ ok: true, deletedKeys });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to delete S3 object' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  return handleDelete(req);
}

export async function DELETE(req: Request) {
  return handleDelete(req);
}
