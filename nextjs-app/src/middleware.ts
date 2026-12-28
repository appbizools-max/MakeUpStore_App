import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const ADMIN_TAB_PREFIXES = [
  '/dashboard',
  '/dashboard_visibility',
  '/reports',
  '/home_banners',
  '/categories',
  '/categories_order',
  '/order_updated',
  '/add_brand',
  '/products',
  '/attributes',
  '/user',
  '/users',
  '/b2b_verification',
  '/b2b-verification',
  '/cancel_fee',
  '/pricing_rules',
  '/abandoned_carts',
  '/search_requests',
  '/approval_center',
  '/employees',
  '/delivery_partners',
  '/upi_verification',
  '/branches',
  '/quick_panel',
  '/settings',
  '/restore_data',
  '/recycle_bin',
  '/seo',
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const lower = pathname.toLowerCase();

  // Rewrite direct admin tab URLs (e.g. /categories, /add_brand, /products/new) to /admin/...
  // so refreshing or opening them directly in Next.js never triggers 404 — Page Not Found.
  const isDirectAdminTab = ADMIN_TAB_PREFIXES.some(
    (prefix) => lower === prefix || lower.startsWith(`${prefix}/`)
  );

  if (isDirectAdminTab) {
    const url = request.nextUrl.clone();
    url.pathname = `/admin${pathname}`;
    return NextResponse.rewrite(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};
