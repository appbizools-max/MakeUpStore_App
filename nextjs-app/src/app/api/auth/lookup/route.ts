import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const rawPhone = url.searchParams.get('phone') || '';
    const cleanDigits = rawPhone.replace(/\D/g, '').slice(-10);

    if (cleanDigits.length < 10) {
      return NextResponse.json({ accounts: [], exists: false });
    }

    const res = await query(
      `SELECT id, user_code, phone, name, email, role, business_name, gst_no, city, state, pincode, address,
              b2b_verified, verification_status, created_at
       FROM users
       WHERE (
           phone = $1
           OR RIGHT(REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g'), 10) = $1
           OR id = ('u_' || $1)
           OR id = ('u_91' || $1)
         )
         AND COALESCE(is_deleted, FALSE) = FALSE
       ORDER BY created_at DESC
       LIMIT 5`,
      [cleanDigits]
    );

    return NextResponse.json({
      exists: res.rows.length > 0,
      accounts: res.rows,
    });
  } catch (err) {
    return NextResponse.json(
      { error: 'Lookup failed', message: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
