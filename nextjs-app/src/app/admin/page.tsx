'use client';

import dynamic from 'next/dynamic';

const LegacyAdminApp = dynamic(
  () => import('@/admin_legacy/App.jsx').then((mod) => mod.default),
  { ssr: false }
);

export default function AdminPortalPage() {
  return <LegacyAdminApp />;
}
