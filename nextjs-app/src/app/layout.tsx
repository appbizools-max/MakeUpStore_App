import type { Metadata } from 'next';
import './globals.css';
import { StoreProvider } from '@/components/store/StoreContext';

export const metadata: Metadata = {
  title: 'Salbeau Beauty | B2C & B2B Cosmetics Store',
  description: 'Shop authentic beauty, skincare, and salon-grade cosmetics with wholesale B2B pricing.',
  icons: {
    icon: '/Logo.png',
    shortcut: '/Logo.png',
    apple: '/Logo.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-gray-900 antialiased">
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
