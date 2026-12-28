'use client';

import dynamic from 'next/dynamic';

const StaticLandingPage = dynamic(
  () => import('@/admin_legacy/components/public/LandingPage').then((mod) => mod.default),
  { ssr: false }
);

export default function HomePage() {
  return <StaticLandingPage />;
}
