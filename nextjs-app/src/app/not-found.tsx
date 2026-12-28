import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-white p-6 text-center">
      <h1 className="text-2xl font-black text-gray-900">404 — Page Not Found</h1>
      <p className="text-xs text-gray-500 mt-2">The page you requested does not exist.</p>
      <Link
        href="/"
        className="mt-4 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold"
      >
        Return Home
      </Link>
    </div>
  );
}
