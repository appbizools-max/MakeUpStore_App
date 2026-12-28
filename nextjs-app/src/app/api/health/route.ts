import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET() {
  try {
    await query('SELECT 1 AS ok');
    return NextResponse.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
  } catch (err) {
    return NextResponse.json(
      { status: 'error', database: 'unreachable', message: err instanceof Error ? err.message : 'DB error' },
      { status: 503 }
    );
  }
}
