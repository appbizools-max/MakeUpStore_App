'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { StoreHeader } from '@/components/store/StoreHeader';
import { useStore } from '@/components/store/StoreContext';

export default function B2BPage() {
  const { user } = useStore();
  const [role, setRole] = useState<'salon' | 'artist' | 'beautician'>('salon');
  const [businessName, setBusinessName] = useState('');
  const [gstNo, setGstNo] = useState('');
  const [documentType, setDocumentType] = useState('business_license');
  const [documentUrl, setDocumentUrl] = useState('');
  const [statusRecord, setStatusRecord] = useState<{ status: string; business_name: string } | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!user) return;
    fetch('/api/b2b', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setStatusRecord(d.verification || null))
      .catch(() => {});
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    const res = await fetch('/api/b2b', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, businessName, gstNo, documentType, documentUrl }),
    });
    const data = await res.json();
    if (res.ok) {
      setStatusRecord(data.verification);
      setMessage('B2B verification submitted! Admin approval will unlock wholesale pricing.');
    } else {
      setMessage(data.error || 'Submission failed');
    }
  };

  return (
    <div className="min-h-screen bg-white">
      <StoreHeader />
      <main className="max-w-xl mx-auto px-4 py-10">
        {!user ? (
          <div className="p-8 text-center border rounded-2xl">
            <p className="text-xs font-bold text-gray-600 mb-3">Sign in as a professional to submit B2B verification.</p>
            <Link href="/login" className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold">Sign In</Link>
          </div>
        ) : (
          <div className="p-6 rounded-2xl border border-pink-100 space-y-4">
            <h1 className="text-lg font-black text-gray-900">B2B Trade Verification</h1>
            {statusRecord && (
              <div className="p-3 rounded-xl bg-brand-50 text-xs font-bold text-brand-700">
                Current Status ({statusRecord.business_name}): <span className="uppercase">{statusRecord.status}</span>
              </div>
            )}
            {message && <p className="text-xs font-bold text-emerald-700 bg-emerald-50 p-2.5 rounded-xl">{message}</p>}
            <form onSubmit={handleSubmit} className="space-y-3">
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'salon' | 'artist' | 'beautician')}
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-gray-200 bg-white"
              >
                <option value="salon">Salon Owner</option>
                <option value="artist">Makeup Artist</option>
                <option value="beautician">Beautician</option>
              </select>
              <input
                required
                placeholder="Salon / Studio Business Name"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-gray-200"
              />
              <input
                placeholder="GST Number (optional)"
                value={gstNo}
                onChange={(e) => setGstNo(e.target.value)}
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-gray-200"
              />
              <select
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-gray-200 bg-white"
              >
                <option value="business_license">Business License / Certificate</option>
                <option value="gst_certificate">GST Certificate</option>
                <option value="pan_card">PAN / Gov ID</option>
              </select>
              <input
                required
                placeholder="Document URL / Storage Reference"
                value={documentUrl}
                onChange={(e) => setDocumentUrl(e.target.value)}
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-gray-200"
              />
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-black uppercase"
              >
                Submit for Verification
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
