import { NextResponse } from 'next/server';
import { z } from 'zod';
import { query } from '@/lib/db';
import { SESSION_COOKIE_NAME, signSessionToken, getServerSession } from '@/lib/auth';

const customerLoginSchema = z.object({
  phone: z.string().min(10).max(15),
  name: z.string().min(1).max(120).optional(),
  email: z.string().max(150).optional(),
  role: z.enum(['general', 'salon', 'artist', 'beautician']).optional(),
  businessName: z.string().max(150).optional(),
  businessType: z.string().max(300).optional(),
  specializations: z.array(z.string()).optional(),
  experience: z.string().max(80).optional(),
  gstNo: z.string().max(30).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  pincode: z.string().max(12).optional(),
  address: z.string().max(300).optional(),
});

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, user: null });
  }
  if (session.actorType === 'customer' && !session.userCode && session.sub) {
    try {
      const res = await query<{ user_code: string | null }>(
        `SELECT user_code FROM users WHERE id = $1 AND is_deleted = FALSE LIMIT 1`,
        [session.sub]
      );
      if (res.rows[0]?.user_code) {
        return NextResponse.json({
          authenticated: true,
          user: { ...session, userCode: res.rows[0].user_code, user_code: res.rows[0].user_code },
        });
      }
    } catch { /* ignore */ }
  }
  return NextResponse.json({ authenticated: true, user: session });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = customerLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
    }

    const cleanPhone = parsed.data.phone.replace(/\D/g, '').slice(-10);
    if (cleanPhone.length < 10) {
      return NextResponse.json({ error: 'Valid 10-digit phone number is required' }, { status: 400 });
    }

    const existing = await query<{
      id: string;
      user_code: string | null;
      phone: string;
      name: string;
      role: string;
      b2b_verified: boolean;
      verification_status: string;
    }>(
      `SELECT id, user_code, phone, name, role, b2b_verified, verification_status
       FROM users WHERE phone = $1 AND is_deleted = FALSE LIMIT 1`,
      [cleanPhone]
    );

    let user = existing.rows[0];
    if (!user) {
      const requestedRole = parsed.data.role || 'general';
      const inserted = await query<{
        id: string;
        user_code: string | null;
        phone: string;
        name: string;
        role: string;
        b2b_verified: boolean;
        verification_status: string;
      }>(
        `INSERT INTO users (phone, name, email, role, business_name, gst_no, city, state, pincode, address, verification_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id, user_code, phone, name, role, b2b_verified, verification_status`,
        [
          cleanPhone,
          parsed.data.name || 'Customer',
          parsed.data.email || '',
          requestedRole,
          parsed.data.businessName || '',
          parsed.data.gstNo || '',
          parsed.data.city || '',
          parsed.data.state || '',
          parsed.data.pincode || '',
          parsed.data.address || '',
          requestedRole === 'general' ? 'approved' : 'pending',
        ]
      );
      user = inserted.rows[0];

      // Ensure B2B registrations appear immediately in Admin Panel's B2B Verifications & Notifications
      if (requestedRole !== 'general' && user?.id) {
        try {
          const existingVer = await query(
            `SELECT id FROM b2b_verifications WHERE user_id = $1 LIMIT 1`,
            [user.id]
          );
          if (existingVer.rows.length === 0) {
            await query(
              `INSERT INTO b2b_verifications (user_id, role, business_name, gst_no, document_type, document_url, status)
               VALUES ($1, $2, $3, $4, 'registration', '', 'pending')`,
              [user.id, requestedRole, parsed.data.businessName || `${parsed.data.name || 'Business'} Studio`, parsed.data.gstNo || '']
            );
          }
          await query(
            `INSERT INTO notifications (target, user_id, title, message, type)
             VALUES ('admin', $1, 'New B2B Registration', $2, 'b2b')`,
            [user.id, `${parsed.data.businessName || parsed.data.name || cleanPhone} (${requestedRole}) registered and is pending verification.`]
          );
        } catch (b2bErr) {
          console.warn('Non-fatal B2B verification queue insert warning:', b2bErr);
        }
      }
    }

    const token = await signSessionToken({
      sub: user.id,
      actorType: 'customer',
      role: user.role,
      name: user.name || 'Customer',
      userCode: user.user_code || undefined,
      phone: user.phone,
      b2bVerified: Boolean(user.b2b_verified && user.verification_status === 'approved'),
    });

    const res = NextResponse.json({ authenticated: true, user, token });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: 'Authentication failed', message: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false });
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
