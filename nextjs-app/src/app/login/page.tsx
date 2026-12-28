'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { StoreHeader } from '@/components/store/StoreHeader';
import { useStore } from '@/components/store/StoreContext';

export default function LoginPage() {
  const { refreshSession } = useStore();
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'general' | 'salon' | 'artist' | 'beautician'>('general');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, name: name || 'Customer', role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Sign in failed');
        return;
      }
      await refreshSession();
      router.push(role === 'general' ? '/' : '/b2b');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white">
      <StoreHeader />
      <main className="max-w-md mx-auto px-4 py-12">
        <form onSubmit={handleLogin} className="p-6 rounded-2xl border border-pink-100 shadow-sm space-y-4">
          <h1 className="text-lg font-black text-gray-900">Sign In to Salbeau</h1>
          <p className="text-xs text-gray-500">Your session stays active securely via HTTP-only cookies until you click Logout.</p>
          {error && <p className="text-xs font-bold text-rose-600 bg-rose-50 p-2 rounded-lg">{error}</p>}
          <input
            required
            placeholder="Mobile Number (10 digits)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-gray-200"
          />
          <input
            placeholder="Your Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-gray-200"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as 'general' | 'salon' | 'artist' | 'beautician')}
            className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-gray-200 bg-white"
          >
            <option value="general">Retail Customer (B2C)</option>
            <option value="salon">Salon Owner (B2B)</option>
            <option value="artist">Makeup Artist (B2B)</option>
            <option value="beautician">Beautician (B2B)</option>
          </select>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-black uppercase"
          >
            {loading ? 'Signing In...' : 'Continue'}
          </button>
        </form>
      </main>
    </div>
  );
}
