import { NextResponse } from 'next/server';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { query } from '@/lib/db';
import { SESSION_COOKIE_NAME, signSessionToken } from '@/lib/auth';

const staffLoginSchema = z.object({
  identifier: z.string().min(2).max(120),
  password: z.string().min(4).max(120),
  portal: z.enum(['admin', 'staff']).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = staffLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid credentials payload' }, { status: 400 });
    }

    const { identifier, password, portal } = parsed.data;
    const trimmedId = identifier.trim();
    const digitsOnly = trimmedId.replace(/\D/g, '');
    const cleanPhone10 = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : '';

    const empRes = await query<{
      id: string;
      employee_code: string;
      name: string;
      email: string;
      phone: string;
      password_hash: string;
      role: string;
      permissions: Record<string, unknown>;
      is_active: boolean;
    }>(
      `SELECT id, employee_code, name, email, phone, password_hash, role, permissions, is_active
       FROM employees
       WHERE (
         LOWER(email) = LOWER($1)
         OR UPPER(employee_code) = UPPER($1)
         OR phone = $1
         OR ($2 <> '' AND RIGHT(REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g'), 10) = $2)
       )
         AND is_deleted = FALSE
       LIMIT 1`,
      [trimmedId, cleanPhone10]
    );

    const emp = empRes.rows[0];
    if (!emp || !emp.is_active) {
      return NextResponse.json({ error: 'Invalid credentials or inactive account' }, { status: 401 });
    }

    const storedHash = String(emp.password_hash || '');
    const valid = storedHash.startsWith('$2')
      ? await bcrypt.compare(password, storedHash)
      : (storedHash.length > 0 && password === storedHash);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const isAdmin = emp.role === 'admin' || emp.role === 'superadmin';
    if (portal === 'staff' && isAdmin) {
      return NextResponse.json(
        { error: 'Administrator credentials cannot be used on the Staff Portal. Please sign in at /admin.' },
        { status: 403 }
      );
    }
    if (portal === 'admin' && !isAdmin) {
      return NextResponse.json(
        { error: 'Staff credentials cannot be used on the Admin Portal. Please sign in at /staff.' },
        { status: 403 }
      );
    }

    const token = await signSessionToken({
      sub: emp.id,
      actorType: 'employee',
      role: emp.role,
      name: emp.name,
      email: emp.email,
      permissions: emp.permissions,
    });

    const res = NextResponse.json({
      authenticated: true,
      token,
      user: {
        id: emp.id,
        employeeCode: emp.employee_code,
        name: emp.name,
        email: emp.email,
        role: emp.role,
        permissions: emp.permissions,
      },
    });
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
      { error: 'Staff login failed', message: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
