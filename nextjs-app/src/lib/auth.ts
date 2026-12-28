import { SignJWT, jwtVerify } from 'jose';
import { cookies, headers } from 'next/headers';

export const SESSION_COOKIE_NAME = 'salbeau_session';

export interface SessionPayload {
  sub: string;
  actorType: 'customer' | 'employee';
  role: string;
  name: string;
  userCode?: string;
  phone?: string;
  email?: string;
  b2bVerified?: boolean;
  permissions?: Record<string, unknown>;
}

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET || 'salbeau-dev-secret-change-in-production-32chars';
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.sub || !payload.actorType || !payload.role) return null;
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function getServerSession(): Promise<SessionPayload | null> {
  const headerStore = await headers();
  const authHeader = headerStore.get('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken) {
      const verified = await verifySessionToken(bearerToken);
      if (verified) return verified;
    }
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function isAdminOrStaff(session: SessionPayload | null): boolean {
  return Boolean(session && session.actorType === 'employee');
}

export function isAdminUser(session: SessionPayload | null): boolean {
  return Boolean(
    session &&
      session.actorType === 'employee' &&
      (session.role === 'admin' || session.role === 'superadmin')
  );
}
