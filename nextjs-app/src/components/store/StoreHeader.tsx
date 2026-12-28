'use client';

import React from 'react';
import Link from 'next/link';
import { ShoppingBag, User, ShieldCheck, LogOut, Search } from 'lucide-react';
import { useStore } from './StoreContext';

export function StoreHeader({ searchQuery, onSearchChange }: { searchQuery?: string; onSearchChange?: (v: string) => void }) {
  const { user, cartCount, logout } = useStore();

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-pink-100">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <img
            src="/Logo.png"
            alt="Salbeau Beauty"
            className="h-11 w-auto object-contain"
          />
        </Link>

        {onSearchChange && (
          <div className="flex-1 max-w-md relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery || ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search lipsticks, serums, brands, SKUs..."
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-gray-200 focus:border-brand-600 focus:outline-none bg-gray-50/70"
            />
          </div>
        )}

        <nav className="flex items-center gap-3 text-xs font-bold">
          <Link href="/orders" className="hidden sm:inline-flex text-gray-600 hover:text-brand-600 px-2 py-1.5">
            Orders
          </Link>
          <Link href="/b2b" className="hidden sm:inline-flex text-gray-600 hover:text-brand-600 px-2 py-1.5">
            B2B Pro
          </Link>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700"
          >
            <ShieldCheck size={14} /> Admin
          </Link>
          <Link
            href="/cart"
            className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-50 text-brand-600 hover:bg-brand-100"
          >
            <ShoppingBag size={15} />
            <span>Bag</span>
            {cartCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-brand-600 text-white">
                {cartCount}
              </span>
            )}
          </Link>
          {user ? (
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:text-rose-600"
              title="Logout"
            >
              <User size={14} />
              <span className="hidden md:inline max-w-[90px] truncate">{user.name}</span>
              <LogOut size={13} />
            </button>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-brand-600 text-white hover:bg-brand-700"
            >
              Sign In
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
